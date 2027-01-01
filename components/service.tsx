"use client";
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  Armchair,
  BellRing,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  HandPlatter,
  LayoutGrid,
  Plus,
  ReceiptText,
  Search,
  Volume2,
  VolumeX,
  Wallet,
  X,
  CircleAlert,
  LockKeyhole,
  Utensils,
  ArrowUpRight,
} from "lucide-react";
import type { Row } from "../lib/db";
import type { Props } from "./manage";
import { pickup, mixed } from "../lib/stations";
import { money } from "../lib/client";
import "./service.css";

const tabs = [
  ["Floor", LayoutGrid],
  ["Requests", BellRing],
  ["Orders", HandPlatter],
  ["Payments", Wallet],
] as const;
type View = (typeof tabs)[number][0];
const orderId = (o: Row) => "#" + o.id.slice(0, 6).toUpperCase();
const oldest = (a: Row, b: Row) =>
  Date.parse(a.created_at) - Date.parse(b.created_at);
const due = (orders: Row[]) =>
  orders.reduce((n, o) => n + (o.paid ? 0 : o.total), 0);
function age(row: Row, now: number) {
  const mins = Math.floor((now - Date.parse(row.created_at)) / 60000);
  return mins < 1
    ? "Just now"
    : mins < 60
      ? mins + "m ago"
      : mins < 1440
        ? Math.floor(mins / 60) + "h " + (mins % 60) + "m ago"
        : Math.floor(mins / 1440) + "d ago";
}
function Drawer({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className="floorDrawer"
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <div className="drawerTitle">
          <h3>{title}</h3>
          <button aria-label="Dismiss" onClick={close}>
            <X size={20} />
          </button>
        </div>
        <div className="drawerContent">{children}</div>
      </div>
    </dialog>
  );
}
function Items({ order }: { order: Row }) {
  return (
    <div className="floorLines">
      {order.lines.map((l: Row) => (
        <div key={l.id}>
          <b>{l.qty}×</b>
          <span>{l.name}</span>
          {money(l.price * l.qty)}
        </div>
      ))}
      {order.notes && <p>{order.notes}</p>}
    </div>
  );
}

export function Service({
  d,
  act,
  now,
  sound,
  toggleSound,
}: Props & { now: number; sound: boolean; toggleSound: () => Promise<void> }) {
  const [view, setView] = useState<View>("Floor"),
    [term, search] = useState(""),
    [table, select] = useState(""),
    [payment, pay] = useState(""),
    [confirmClose, confirm] = useState(false),
    [pick, picker] = useState(false),
    [filter, choose] = useState("All");
  const orders: Row[] = d.orders
    .filter((o: Row) => o.status !== "Served" || !o.paid)
    .sort(oldest);
  const calls: Row[] = [...d.calls].sort(oldest);
  const ready = orders.filter(pickup);
  const unpaid = orders.filter((o) => !o.paid);
  const open = orders.filter((o) => o.status !== "Served");
  const tables: Row[] = d.tables;
  const byTable = (label: string) => orders.filter((o) => o.label === label);
  const requests = (label: string) => calls.filter((c) => c.label === label);
  const active = (label: string) =>
    !!(byTable(label).length || requests(label).length);
  const activeCount = tables.filter((t) => active(t.label)).length;
  const selected = tables.find((t) => t.id === table);
  const bill = unpaid.find((o) => o.id === payment);
  const counts = {
    Floor: 0,
    Requests: calls.length,
    Orders: ready.length,
    Payments: unpaid.length,
  };
  const go = (key: View, mode = "All") => {
    setView(key);
    search("");
    choose(mode);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const close = () => {
    pay("");
    confirm(false);
    select("");
    picker(false);
  };
  const find = (x: Row) =>
    [
      "table " + x.label,
      orderId(x),
      x.kind,
      x.status,
      ...(x.lines || []).map((l: Row) => l.name),
    ]
      .join(" ")
      .toLowerCase()
      .includes(term.trim().toLowerCase());
  const showTable = (label: string) =>
    select(tables.find((t) => t.label === label)?.id || "");
  const filtered = tables.filter(
    (t) =>
      find(t) &&
      (filter === "All" ||
        (filter === "Active"
          ? active(t.label)
          : filter === "Open"
            ? t.available && !active(t.label)
            : !t.available)),
  );
  const task = (c: Row) => {
    const assist = c.kind === "Assistance",
      Icon = assist ? BellRing : ReceiptText;
    return (
      <div key={c.id} className="floorTask">
        <button
          className="taskInfo"
          onClick={() => showTable(c.label)}
          disabled={!!selected}
        >
          <i className={assist ? "callIcon" : "billIcon"}>
            <Icon size={19} />
          </i>
          <span>
            <strong>{assist ? "Waiter requested" : "Bill requested"}</strong>
            <small>
              Table {c.label} · {age(c, now)}
            </small>
          </span>
        </button>
        <button
          className="finishCall"
          onClick={() => act("done", { id: c.id })}
        >
          <Check size={16} />
          Done
        </button>
      </div>
    );
  };
  const ticket = (o: Row, isBill = false) => (
    <article className="serviceTicket" key={o.id}>
      <div className="ticketHeading">
        <div>
          <strong>{selected ? orderId(o) : "Table " + o.label}</strong>
          <small>
            {!selected && orderId(o) + " · "}
            {age(o, now)}
          </small>
        </div>
        <span
          className={"floorTag " + (o.status === "Ready" ? "mint" : "blueTag")}
        >
          {o.status}
        </span>
      </div>
      {mixed(o) && (
        <p>
          Kitchen · {o.kitchen_status}　 Bar · {o.bar_status}
        </p>
      )}
      <Items order={o} />
      <div className="serviceTotal">
        <span>
          {o.method === "simulation" || o.method === "razorpay_test"
            ? o.paid
              ? "Test paid · No money moved"
              : "Test checkout"
            : o.method === "razorpay"
              ? o.paid
                ? "Paid via Razorpay"
                : "Awaiting Razorpay"
              : o.paid
                ? "Paid"
                : o.method === "upi"
                  ? "Merchant UPI"
                  : "Pay at counter"}
        </span>
        <strong>{money(o.total)}</strong>
      </div>
      {mixed(o) &&
        !isBill &&
        ["bar", "kitchen"].map(
          (station) =>
            o[station + "_status"] === "Ready" && (
              <button
                key={station}
                className="floorAction serve"
                onClick={() =>
                  act("advance", { id: o.id, status: "Ready", station })
                }
              >
                <Check size={17} />
                Mark {station === "bar" ? "drinks" : "food"} served
              </button>
            ),
        )}
      {!mixed(o) && o.status === "Ready" && !isBill && (
        <button
          className="floorAction serve"
          onClick={() => act("advance", { id: o.id, status: o.status })}
        >
          <Check size={17} />
          Mark served
        </button>
      )}
      {!o.paid &&
        ["counter", "upi"].includes(o.method) &&
        (selected || isBill) && (
          <button className="floorAction" onClick={() => pay(o.id)}>
            <Wallet size={17} />
            Review payment
          </button>
        )}
    </article>
  );
  const empty = (text: string) => (
    <div className="floorEmpty">
      <CheckCircle2 size={21} />
      {term ? "No matches found" : text}
    </div>
  );
  const filters = (options: string[]) => (
    <div className="floorFilters">
      {options.map((f) => (
        <button key={f} aria-pressed={filter === f} onClick={() => choose(f)}>
          {f}
        </button>
      ))}
    </div>
  );
  const tableTickets = selected ? byTable(selected.label) : [];
  const visibleOrders = (
    view === "Payments"
      ? unpaid
      : filter === "Ready"
        ? ready
        : filter === "In progress"
          ? open.filter((o) => o.status !== "Ready")
          : open
  ).filter(find);
  const timeline = [...calls, ...ready].sort(oldest);
  const review = payment ? (
    <Drawer title="Verify payment" close={() => pay("")}>
      {bill ? (
        <>
          <div className="verifyAmount">
            <small>
              Table {bill.label} · {orderId(bill)}
            </small>
            <strong>{money(bill.total)}</strong>
            <p>{bill.method === "upi" ? "Merchant UPI" : "Counter payment"}</p>
          </div>
          <Items order={bill} />
          <p className="verifyHint">
            <CircleAlert size={19} />
            {bill.method === "upi"
              ? "Check the credit in the merchant’s UPI app before confirming."
              : "Confirm only after the counter has received the full amount."}
          </p>
          <button
            className="floorAction"
            onClick={async () => {
              if (await act("pay", { id: bill.id })) pay("");
            }}
          >
            Confirm receipt of {money(bill.total)}
          </button>
          <button className="cancelFloor" onClick={() => pay("")}>
            Cancel
          </button>
        </>
      ) : (
        <p>This bill is no longer outstanding.</p>
      )}
    </Drawer>
  ) : null;
  return (
    <div className="serviceBoard">
      <div className="floorHeader">
        <div>
          <h2>Table service</h2>
          <p>
            <Clock3 size={14} />
            {new Date(now).toLocaleTimeString("en-IN", {
              timeZone: "Asia/Kolkata",
              hour: "numeric",
              minute: "2-digit",
            })}{" "}
            · {activeCount} of {tables.length} tables active
          </p>
        </div>
        <div className="floorTools">
          <button
            aria-label="Service alerts"
            title="Sound for requests and ready orders"
            aria-pressed={sound}
            onClick={toggleSound}
          >
            {sound ? <Volume2 /> : <VolumeX />}
            <span>Sound {sound ? "on" : "off"}</span>
          </button>
          <button className="floorAction" onClick={() => picker(true)}>
            <Plus />
            New order
          </button>
        </div>
      </div>
      <div className="floorNav">
        {tabs.map(([key, Icon]) => (
          <button
            key={key}
            aria-current={view === key ? "page" : undefined}
            onClick={() => go(key)}
          >
            <Icon size={19} />
            {key}
            {counts[key] > 0 && <b>{counts[key]}</b>}
          </button>
        ))}
      </div>
      {view === "Floor" && (
        <div className="floorSummary">
          <button onClick={() => go("Requests")}>
            <i className="callIcon">
              <BellRing />
            </i>
            Requests<strong>{calls.length}</strong>
          </button>
          <button onClick={() => go("Orders", "Ready")}>
            <i className="readyIcon">
              <HandPlatter />
            </i>
            Ready to serve<strong>{ready.length}</strong>
          </button>
          <button onClick={() => go("Payments")}>
            <i className="billIcon">
              <Wallet />
            </i>
            Unpaid<strong>{money(due(unpaid))}</strong>
          </button>
        </div>
      )}
      <div className={view === "Floor" ? "floorSplit" : ""}>
        <section className="floorPanel">
          <div className="floorPanelHead">
            <h3>
              {view === "Floor"
                ? "Tables"
                : view === "Requests"
                  ? "Guest requests"
                  : view === "Orders"
                    ? "Active orders"
                    : "Outstanding bills"}
            </h3>
            <label className="floorSearch">
              <Search size={16} />
              <input
                type="search"
                aria-label="Search service"
                placeholder={view === "Floor" ? "Find table" : "Search"}
                value={term}
                onChange={(e) => search(e.target.value)}
              />
            </label>
          </div>
          {view === "Floor" ? (
            <>
              {filters(["All", "Active", "Open", "Closed"])}
              <div className="tableMap">
                {filtered.map((t) => {
                  const list = byTable(t.label),
                    req = requests(t.label),
                    served = list.filter(pickup).length,
                    amount = due(list);
                  const state = !t.available
                    ? "Closed"
                    : active(t.label)
                      ? "Active"
                      : "Open";
                  return (
                    <button
                      className={"tableTile " + state}
                      key={t.id}
                      onClick={() => select(t.id)}
                    >
                      <div>
                        <Armchair size={20} />
                        <span>{state}</span>
                      </div>
                      <strong>Table {t.label}</strong>
                      <small>
                        {amount
                          ? money(amount) + " due"
                          : list.length
                            ? list.length + " paid"
                            : t.available
                              ? "Take order"
                              : "Ordering paused"}
                        <ChevronRight size={15} />
                      </small>
                      {(req.length > 0 || served > 0) && (
                        <div className="tableFlags">
                          {!!req.length && (
                            <b>
                              <BellRing size={14} />
                              {req.length}
                            </b>
                          )}
                          {!!served && (
                            <b>
                              <HandPlatter size={15} />
                              {served}
                            </b>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
              {!filtered.length && empty("No tables in this view")}
            </>
          ) : view === "Requests" ? (
            <>
              {calls.filter(find).map(task)}
              {!calls.filter(find).length && empty("All requests handled")}
            </>
          ) : (
            <>
              {view === "Orders" && filters(["All", "In progress", "Ready"])}
              <div className="serviceList">
                {visibleOrders.map((o) => ticket(o, view === "Payments"))}
              </div>
              {!visibleOrders.length &&
                empty(
                  view === "Orders"
                    ? "No orders in this view"
                    : "All bills settled",
                )}
            </>
          )}
        </section>
        {view === "Floor" && (
          <section className="floorPanel">
            <div className="floorPanelHead">
              <h3>Needs attention</h3>
              <span className="taskCount" aria-live="polite">
                {timeline.length}
              </span>
            </div>
            {timeline.map((x) =>
              x.kind ? (
                task(x)
              ) : (
                <button
                  className="floorTask taskInfo"
                  key={x.id}
                  onClick={() => showTable(x.label)}
                >
                  <i className="readyIcon">
                    <HandPlatter size={20} />
                  </i>
                  <span>
                    <strong>Ready to serve</strong>
                    <small>
                      Table {x.label} · {orderId(x)}
                    </small>
                  </span>
                  <ChevronRight size={18} />
                </button>
              ),
            )}
            {!timeline.length && empty("No pending calls or pickups")}
          </section>
        )}
      </div>
      {pick && (
        <Drawer title="New order" close={close}>
          <p>Choose a table to open its menu.</p>
          {tables
            .filter((t) => t.available)
            .map((t) => (
              <a
                key={t.id}
                className="tableLink"
                href={"/menu?table=" + t.token}
                target="_blank"
                rel="noreferrer"
              >
                <Utensils size={16} />
                Table {t.label}
                <ArrowUpRight size={18} />
              </a>
            ))}
          {!tables.some((t) => t.available) && (
            <p>No tables are open for orders.</p>
          )}
        </Drawer>
      )}
      {selected && !payment && (
        <Drawer title={"Table " + selected.label} close={close}>
          {confirmClose ? (
            <>
              <p>
                Closing this table ends all current guest ordering sessions.
                Guests will need to scan again after reopening.
              </p>
              <button
                className="floorAction"
                onClick={async () => {
                  if (await act("availability", { id: selected.id })) close();
                }}
              >
                Close table
              </button>
              <button className="cancelFloor" onClick={() => confirm(false)}>
                Cancel
              </button>
            </>
          ) : (
            <>
              {selected.available && (
                <a
                  className="floorAction"
                  href={"/menu?table=" + selected.token}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Plus size={18} />
                  Take order
                  <ArrowUpRight size={16} />
                </a>
              )}
              {requests(selected.label).map(task)}
              {!!tableTickets.length && (
                <div className="serviceTotal">
                  Outstanding<strong>{money(due(tableTickets))}</strong>
                </div>
              )}
              {tableTickets.map((o) => ticket(o))}
              {!tableTickets.length && <p>No open tickets for this table.</p>}
              <button
                className="cancelFloor"
                onClick={async () => {
                  if (selected.available) confirm(true);
                  else if (await act("availability", { id: selected.id }))
                    close();
                }}
              >
                <LockKeyhole size={15} />
                {selected.available ? "Close" : "Open"} table
              </button>
            </>
          )}
        </Drawer>
      )}
      {review}
    </div>
  );
}
