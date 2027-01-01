"use client";
import { useState } from "react";
import { api, money } from "../../lib/client";
import type { Row } from "../../lib/db";

type Razor = new (options: Row) => { open(): void };
async function loadCheckout() {
  const host = window as Window & { Razorpay?: Razor };
  if (!host.Razorpay)
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve();
      script.onerror = () =>
        reject(Error("Checkout could not load. Please retry."));
      document.head.append(script);
    });
  if (!host.Razorpay) throw Error("Checkout unavailable.");
  return host.Razorpay;
}
export default function Checkout({
  order,
  session,
  available,
  refresh,
}: {
  order: Row;
  session: string;
  available: boolean;
  refresh: () => Promise<boolean>;
}) {
  const [busy, setBusy] = useState(false),
    [demo, show] = useState(false),
    [message, say] = useState("");
  const test = order.method !== "razorpay";
  if (order.paid)
    return (
      <p role="status">
        {test
          ? "Test payment successful · No money moved"
          : "Paid via Razorpay"}
      </p>
    );
  if (!available)
    return <p>Checkout unavailable. Ask staff to check the payment.</p>;
  async function start(simulate = false) {
    setBusy(true);
    say("");
    const context = {
      id: order.id,
      session,
      token: new URLSearchParams(location.search).get("table"),
    };
    try {
      const result = await api(simulate ? "simulate" : "checkout", {
        ...context,
        outcome: simulate ? "success" : undefined,
      });
      if (result.verified) {
        show(false);
        await refresh();
        return;
      }
      if (result.simulation) {
        show(true);
        return;
      }
      const Razorpay = await loadCheckout();
      await new Promise<void>((resolve, reject) => {
        const modal = new Razorpay({
          ...result,
          handler: async (response: Row) => {
            try {
              await api("verify", {
                ...context,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              });
              await refresh();
              resolve();
            } catch (e) {
              reject(e);
            }
          },
          modal: {
            ondismiss: () => {
              say(
                "Checkout closed. Check your payment status before retrying.",
              );
              resolve();
            },
          },
        });
        modal.open();
      });
    } catch (e) {
      say((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="onlineCheckout">
      <strong>
        {order.method === "simulation"
          ? "Local payment simulator"
          : test
            ? "Razorpay · Test mode"
            : "Razorpay"}
      </strong>
      {test && <small>Test only. No money will move.</small>}
      {demo ? (
        <>
          <button
            className="foodAction"
            disabled={busy}
            onClick={() => start(true)}
          >
            Simulate success · {money(order.total)}
          </button>
          <button
            disabled={busy}
            onClick={() => {
              show(false);
              say("Simulated failure. This order is still unpaid.");
            }}
          >
            Simulate failure
          </button>
          <button
            disabled={busy}
            onClick={() => {
              show(false);
              say("Checkout cancelled. Your order is still open.");
            }}
          >
            Cancel
          </button>
        </>
      ) : (
        <button disabled={busy} className="foodAction" onClick={() => start()}>
          {busy
            ? "Checking payment…"
            : (test ? "Test checkout · " : "Pay ") + money(order.total)}
        </button>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
