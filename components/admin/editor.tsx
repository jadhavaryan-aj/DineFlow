import { useEffect, useState, useRef } from "react";
import { X, ShieldCheck, CalendarDays } from "lucide-react";
import { compactDate, priceLabel } from "./analytics";
import type { Props } from "../manage";
import type { Row } from "../../lib/db";
export type Editor = { kind: "restaurant" | "price"; record: Row };
export function EditorPanel({
  editor,
  d,
  act,
  close,
  busy,
}: Props & { editor: Editor; close: () => void; busy: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const r = editor.record;
  const [plan, setPlan] = useState(r.plan),
    [price, setPrice] = useState(String(r.price ?? "")),
    [action, ask] = useState(""),
    [error, fail] = useState(false);
  const pricing = editor.kind === "price",
    suspend = r.state === "active";
  const stateButton = suspend
    ? "Suspend restaurant"
    : r.state === "pending"
      ? "Approve restaurant"
      : "Reactivate restaurant";
  const selected = d.plans.find((p: Row) => p.name === plan);
  const submit = async () => {
    const payload = pricing
      ? { name: r.name, price: price === "" ? null : Number(price) }
      : action === "plan"
        ? { id: r.id, plan, expectedExpiry: r.expires }
        : { id: r.id, state: suspend ? "suspended" : "active" };
    if (await act(action, payload)) close();
    else fail(true);
  };
  return (
    <dialog
      className="platformDialog"
      ref={ref}
      aria-label={r.name}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current && !busy) close();
      }}
    >
      <div className="stack">
        <div className="sectionHead">
          <small>{pricing ? "PLAN PRICING" : "RESTAURANT DETAILS"}</small>
          <button aria-label="Close details" onClick={close}>
            <X />
          </button>
        </div>
        <h2>{r.name}</h2>
        {error && (
          <p role="alert">
            Could not save. Close and reopen to check the latest details.
          </p>
        )}
        {action ? (
          <>
            <h3>
              {action === "state"
                ? stateButton
                : pricing
                  ? "Change monthly price"
                  : "Record paid month"}
              ?
            </h3>
            <p>
              {pricing
                ? "The new list price " +
                  (price === "" ? "(custom)" : "of ₹" + price) +
                  " will appear on the pricing page and in recurring revenue estimates."
                : action === "state"
                  ? suspend
                    ? "Staff and guest ordering will be blocked until you reactivate this restaurant."
                    : r.valid
                      ? "This enables staff access and guest ordering."
                      : "This changes the account state. A renewal is still required before ordering can resume."
                  : "Confirm that you received payment for " +
                    plan +
                    " (" +
                    priceLabel(selected) +
                    "). This switches the plan immediately and adds one month from the later of today or the current expiry. No charge will be collected."}
            </p>
            <button
              className={
                "btn " +
                (suspend && action === "state" ? "warningAction" : "primary")
              }
              disabled={busy || error}
              onClick={submit}
            >
              Confirm{" "}
              {pricing
                ? "price"
                : action === "plan"
                  ? "paid month"
                  : suspend
                    ? "suspension"
                    : "activation"}
            </button>
            <button className="btn outlineBtn" onClick={() => ask("")}>
              Cancel
            </button>
          </>
        ) : pricing ? (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              ask("price");
            }}
          >
            <label>
              Monthly price in INR
              <input
                type="number"
                min={0}
                max={100000}
                required={r.name !== "Enterprise"}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="Custom"
              />
            </label>
            {r.name === "Enterprise" && (
              <small>Leave blank for custom pricing.</small>
            )}
            <button className="btn primary">Review price</button>
          </form>
        ) : (
          <>
            <p>{r.owner || "Owner email unavailable"}</p>
            <div className="profileFacts">
              {Object.entries({
                Account: r.state,
                Registered: compactDate(r.created_at),
                Orders: r.usage_count,
                Plan: r.plan,
                Subscription:
                  (r.paid ? "Paid" : "Trial") + (r.valid ? "" : " · expired"),
                Expires: compactDate(r.expires),
              }).map(([k, v]) => (
                <div key={k}>
                  {k}
                  <strong>{v}</strong>
                </div>
              ))}
            </div>
            <h3>
              <CalendarDays size={17} />
              Subscription
            </h3>
            <select
              aria-label="Subscription plan"
              value={plan}
              onChange={(e) => setPlan(e.target.value)}
            >
              {d.plans.map((p: Row) => (
                <option key={p.name} value={p.name}>
                  {p.name} · {priceLabel(p)}
                </option>
              ))}
            </select>
            <button className="btn primary" onClick={() => ask("plan")}>
              Record paid month
            </button>
            <h3>
              <ShieldCheck size={18} />
              Account access
            </h3>
            <button
              className={"btn outlineBtn " + (suspend ? "dangerText" : "")}
              onClick={() => ask("state")}
            >
              {stateButton}
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}
