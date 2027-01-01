import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { run } from "../lib/service";
import { transaction } from "../lib/db";
import { webhook, paymentMode } from "../lib/razorpay";
const tenant = "22222222-2222-4222-8222-222222222222";
const token = "33333333-3333-4333-8333-333333333333";
const guest = (action: string, body = {}) =>
  run({ token, action, ...body }, null, "local") as Promise<any>;
const staff = (action: string, body = {}) =>
  run(
    { action, ...body },
    { id: "11111111-1111-4111-8111-111111111111", email: "demo@example.test" },
    "local",
  ) as Promise<any>;
test("local checkout protects order ownership and excludes simulated receipts", async () => {
  Object.assign(process.env, {
    APP_ORIGIN: "http://127.0.0.1:3100",
    RAZORPAY_RESTAURANT_ID: tenant,
    RAZORPAY_MODE: "simulation",
  });
  assert.equal(paymentMode(randomUUID()), null);
  const { session, items } = await guest("open");
  const body = {
    session,
    method: "simulation",
    notes: "",
    retry: randomUUID(),
    lines: [{ item: items[0].id, qty: 1, extras: [] }],
  };
  await assert.rejects(guest("order", { ...body, method: "razorpay" }));
  const {
    orders: [o],
  } = await guest("order", body);
  const ref = { session, id: o.id, outcome: "success" };
  await assert.rejects(staff("pay", { id: o.id }));
  await assert.rejects(
    guest("simulate", { ...ref, session: (await guest("open")).session }),
  );
  await assert.rejects(guest("simulate", { ...ref, outcome: "failure" }));
  assert.equal(
    (await guest("checkout", { ...ref, amount: 1 })).amount,
    o.total * 100,
  );
  assert.equal((await guest("read", { session })).orders[0].paid, null);
  for (let i = 0; i < 2; i++)
    assert.ok((await guest("simulate", ref)).verified);
  assert.ok((await guest("read", { session })).orders[0].paid);
  assert.deepEqual((await staff("read")).sales, []);
});
test("Razorpay signed checkout, captured amount verification and webhook replay", async (t) => {
  Object.assign(process.env, {
    RAZORPAY_MODE: "test",
    RAZORPAY_KEY_ID: "rzp_test_example",
    RAZORPAY_KEY_SECRET: "testsecret",
    RAZORPAY_WEBHOOK_SECRET: "testhook",
    RAZORPAY_RESTAURANT_ID: tenant,
  });
  const { session, items } = await guest("open");
  const order = async () =>
    (
      await guest("order", {
        session,
        method: "razorpay_test",
        notes: "",
        retry: randomUUID(),
        lines: [{ item: items[0].id, qty: 1, extras: [] }],
      })
    ).orders[0];
  const o = await order();
  const ref = { session, id: o.id };
  const p = {
    order_id: "order_abc",
    id: "pay_123",
    status: "captured",
    captured: true,
    currency: "INR",
    amount: o.total * 100,
  };
  let creates = 0;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.endsWith("/orders")) {
      creates++;
      return Response.json({
        id: p.order_id,
        amount: p.amount,
        currency: "INR",
      });
    }
    return Response.json(p);
  });
  for (let i = 0; i < 2; i++)
    assert.equal((await guest("checkout", ref)).order_id, p.order_id);
  assert.equal(creates, 1);
  const signed = {
    ...ref,
    razorpay_order_id: p.order_id,
    razorpay_payment_id: p.id,
    razorpay_signature: createHmac("sha256", "testsecret")
      .update("order_abc|pay_123")
      .digest("hex"),
  };
  await assert.rejects(
    guest("verify", { ...signed, razorpay_signature: "0".repeat(64) }),
  );
  p.amount++;
  await assert.rejects(guest("verify", signed));
  p.amount--;
  p.status = "authorized";
  await assert.rejects(guest("verify", signed));
  p.status = "captured";
  assert.ok((await guest("verify", signed)).verified);
  const next = await order();
  p.order_id = "order_def";
  p.id = "pay_456";
  await guest("checkout", { session, id: next.id });
  const raw = Buffer.from(
    JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: p } },
    }),
  );
  await assert.rejects(webhook(raw, "bad"));
  for (let i = 0; i < 2; i++)
    await webhook(
      raw,
      createHmac("sha256", "testhook").update(raw).digest("hex"),
    );
  assert.equal(
    (
      await transaction((q) =>
        q("select * from payments where gateway_payment='pay_456'"),
      )
    ).length,
    1,
  );
  assert.deepEqual((await staff("read")).sales, []);
});
