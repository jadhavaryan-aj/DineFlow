import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { transaction, type Query, type Row } from "./db";
import { HttpError } from "./http";
import { ensure } from "./orders";

export function paymentMode(restaurant: string) {
  const env = process.env;
  if (!restaurant || env.RAZORPAY_RESTAURANT_ID !== restaurant) return null;
  if (
    env.RAZORPAY_MODE === "simulation" &&
    /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(env.APP_ORIGIN || "")
  )
    return "simulation";
  const mode = env.RAZORPAY_MODE;
  if (
    (mode === "test" || mode === "live") &&
    env.RAZORPAY_KEY_ID?.startsWith("rzp_" + mode + "_") &&
    env.RAZORPAY_KEY_SECRET &&
    env.RAZORPAY_WEBHOOK_SECRET &&
    (mode === "test" || env.APP_ORIGIN?.startsWith("https://"))
  )
    return mode === "live" ? "razorpay" : "razorpay_test";
  return null;
}
function authentic(body: Buffer | string, signature: unknown, key: string) {
  if (typeof signature !== "string" || !/^[0-9a-f]{64}$/.test(signature))
    return false;
  return timingSafeEqual(
    createHmac("sha256", key).update(body).digest(),
    Buffer.from(signature, "hex"),
  );
}
async function gateway(path: string, body?: Row) {
  const env = process.env;
  const headers = {
    Authorization:
      "Basic " +
      Buffer.from(env.RAZORPAY_KEY_ID + ":" + env.RAZORPAY_KEY_SECRET).toString(
        "base64",
      ),
    "Content-Type": "application/json",
  };
  const res = await fetch("https://api.razorpay.com/v1/" + path, {
    method: body ? "POST" : "GET",
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(6000),
    redirect: "error",
    cache: "no-store",
  });
  if (!res.ok)
    throw new HttpError(
      502,
      "Razorpay is unavailable. Check your order before retrying.",
    );
  return res.json();
}
async function settle(q: Query, o: Row, p: Row) {
  ensure(
    p.order_id === o.gateway_order &&
      p.status === "captured" &&
      p.captured === true &&
      p.currency === "INR" &&
      p.amount === o.total * 100 &&
      /^pay_[a-zA-Z0-9]+$/.test(p.id),
  );
  const [receipt] = await q(
    "insert into payments(restaurant_id,order_id,amount,gateway_payment,sandbox) values($1,$2,$3,$4,$5) on conflict(order_id) do nothing returning id",
    [o.restaurant_id, o.id, o.total, p.id, o.method !== "razorpay"],
  );
  if (!receipt) {
    const [prior] = await q(
      "select gateway_payment from payments where order_id=$1",
      [o.id],
    );
    ensure(prior?.gateway_payment === p.id);
  } else
    await q(
      "insert into audit_logs(restaurant_id,action,subject) values($1,$2,$3)",
      [
        o.restaurant_id,
        o.method === "razorpay" ? "gateway-captured" : "test-payment",
        o.id,
      ],
    );
  return { verified: true };
}
export async function checkout(q: Query, r: string, session: string, b: Row) {
  const mode = paymentMode(r);
  ensure(mode && session);
  const [o] = await q(
    "select * from orders where id=$1 and session_id=$2 and method=$3 for update",
    [z.uuid().parse(b.id), session, mode],
  );
  ensure(o);
  const [paid] = await q("select id from payments where order_id=$1", [o.id]);
  if (paid) return { verified: true };
  const amount = o.total * 100;
  if (mode === "simulation") {
    if (b.action === "checkout") return { simulation: true, amount };
    ensure(b.action === "simulate" && b.outcome === "success");
    return settle(q, o, {
      order_id: null,
      id: "pay_sim" + o.id.replaceAll("-", ""),
      amount,
      currency: "INR",
      captured: true,
      status: "captured",
    });
  }
  if (b.action === "checkout") {
    if (!o.gateway_order) {
      const order = await gateway("orders", {
        amount,
        currency: "INR",
        receipt: o.id,
      });
      ensure(
        /^order_[a-zA-Z0-9]+$/.test(order.id) &&
          order.amount === amount &&
          order.currency === "INR",
      );
      await q("update orders set gateway_order=$1 where id=$2", [
        order.id,
        o.id,
      ]);
      o.gateway_order = order.id;
    }
    return {
      key: process.env.RAZORPAY_KEY_ID,
      amount,
      currency: "INR",
      order_id: o.gateway_order,
    };
  }
  const payment = z
    .string()
    .regex(/^pay_[a-zA-Z0-9]+$/)
    .parse(b.razorpay_payment_id);
  ensure(
    b.action === "verify" &&
      o.gateway_order &&
      b.razorpay_order_id === o.gateway_order &&
      authentic(
        o.gateway_order + "|" + payment,
        b.razorpay_signature,
        process.env.RAZORPAY_KEY_SECRET!,
      ),
  );
  const p = await gateway("payments/" + payment);
  ensure(p.id === payment);
  if (p.status !== "captured")
    throw new HttpError(
      409,
      "Payment pending. Wait for confirmation before retrying.",
    );
  return settle(q, o, p);
}
export async function webhook(raw: Buffer, signature: string | null) {
  const r = process.env.RAZORPAY_RESTAURANT_ID || "";
  const mode = paymentMode(r);
  ensure(
    mode &&
      mode !== "simulation" &&
      authentic(raw, signature, process.env.RAZORPAY_WEBHOOK_SECRET!),
  );
  const event = JSON.parse(raw.toString());
  if (event.event !== "payment.captured") return;
  const p = event.payload?.payment?.entity;
  ensure(p?.order_id);
  await transaction(async (q) => {
    await q("select set_config('app.tenant',$1,true)", [r]);
    await q("set local role dine_app");
    const [o] = await q(
      "select * from orders where gateway_order=$1 and method=$2 for update",
      [p.order_id, mode],
    );
    if (o) await settle(q, o, p);
  });
}
