"use client";
import { BarChart, Bar, Tooltip, XAxis, ResponsiveContainer } from "recharts";
import { pickup } from "../lib/stations";
import { money } from "../lib/client";
import type { Row } from "../lib/db";
import { useState } from "react";
import {
  IndianRupee,
  ReceiptText,
  Wallet,
  Grid2x2,
  ArrowRight,
  Utensils,
  ChevronDown,
  CircleCheck,
  ChefHat,
  BellRing,
  Download,
} from "lucide-react";
const ist = "Asia/Kolkata";
export default function Reports({
  d,
  go,
  reports,
}: {
  d: Row;
  go: (tab: string) => void;
  reports: boolean;
}) {
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Kolkata",
  });
  const sales: Row[] = d.sales,
    day = sales.find((x) => x.day === today);
  const months: Record<string, number> = {};
  for (const s of sales) {
    const key = s.day.slice(0, 7);
    months[key] = (months[key] || 0) + s.revenue;
  }
  const active = new Set(
    d.orders
      .filter((o: Row) => !o.paid || o.status !== "Served")
      .map((o: Row) => o.label),
  );
  const [filter, setFilter] = useState("All orders");
  const [expanded, setExpanded] = useState("");
  const orders: Row[] = d.orders;
  const due = orders.filter((o) => !o.paid);
  const todayOrders = orders.filter(
    (o) =>
      new Date(o.created_at).toLocaleDateString("sv-SE", { timeZone: ist }) ===
      today,
  );
  const list =
    filter === "Today"
      ? todayOrders
      : filter === "Unpaid"
        ? due
        : filter === "In progress"
          ? orders.filter((o) => o.status !== "Served")
          : orders;
  const metrics = [
    {
      label: "Today’s sales",
      value: money(day?.revenue || 0),
      icon: IndianRupee,
      hint: (day?.count || 0) + " paid orders",
      link: "Reports",
    },
    {
      label: "Orders today",
      value: todayOrders.length,
      icon: ReceiptText,
      hint: todayOrders.filter((o) => o.status === "Served").length + " served",
      link: "Today",
    },
    {
      label: "Outstanding",
      value: money(due.reduce((n, o) => n + o.total, 0)),
      icon: Wallet,
      hint: due.length + " unpaid orders",
      link: "Service",
    },
    {
      label: "Active tables",
      value: active.size,
      icon: Grid2x2,
      hint: "Of " + d.tables.length + " tables",
      link: "Tables",
    },
  ];
  if (!reports)
    return (
      <>
        <div className="metrics">
          {metrics.map(({ label, value, icon: Icon, hint, link }) => (
            <button
              key={label}
              className="card metric"
              onClick={() => {
                if (link !== "Today") return go(link);
                setFilter("Today");
                document
                  .getElementById("recent-orders")
                  ?.scrollIntoView({ block: "center" });
              }}
            >
              <span>
                <Icon size={19} />
              </span>
              {label}
              <strong>{value}</strong>
              <small>{hint}</small>
            </button>
          ))}
        </div>
        <div className="overviewGrid">
          <div className="stack min-w-0">
            <section id="recent-orders" className="card ledger">
              <div className="sectionHead">
                <h3>Recent orders</h3>
                <select
                  aria-label="Filter orders"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  {["All orders", "Today", "In progress", "Unpaid"].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div className="ticketRow heading">
                <span>Order</span>
                <span>Table</span>
                <span>Status</span>
                <span>
                  <span className="payLabel">Payment</span>
                  <span className="mobileState">Status</span>
                </span>
                <span>Total</span>
              </div>
              {!list.length && (
                <div className="empty">
                  <ReceiptText />
                  No matching orders
                </div>
              )}
              <div className="orderScroll">
                {list.map((o) => (
                  <div key={o.id}>
                    <button
                      className="ticketRow"
                      onClick={() => setExpanded(expanded === o.id ? "" : o.id)}
                      aria-expanded={expanded === o.id}
                    >
                      <span>
                        <b>#{o.id.slice(0, 6).toUpperCase()}</b>
                        <small>
                          {new Date(o.created_at).toLocaleString("en-IN", {
                            timeZone: ist,
                            hour: "numeric",
                            minute: "2-digit",
                            ...(todayOrders.includes(o)
                              ? {}
                              : { day: "numeric", month: "short" }),
                          })}
                        </small>
                      </span>
                      <span>{o.label}</span>
                      <span>
                        <i
                          className={
                            o.status === "Served" ? "tag green" : "tag amber"
                          }
                        >
                          {o.status}
                        </i>
                      </span>
                      <span>
                        <small className="mobileState">{o.status}</small>
                        <i className={o.paid ? "tag green" : "tag amber"}>
                          {["simulation", "razorpay_test"].includes(o.method)
                            ? o.paid
                              ? "Test paid"
                              : "Test pending"
                            : o.paid
                              ? "Paid"
                              : "Unpaid"}
                        </i>
                      </span>
                      <b>{money(o.total)}</b>
                      <ChevronDown size={15} />
                    </button>
                    {expanded === o.id && (
                      <div className="lineDetails">
                        {o.lines.map((l: Row) => (
                          <div className="row justify-between" key={l.id}>
                            <span>
                              {l.qty} × {l.name} ·{" "}
                              {l.station === "bar" ? "Bar" : "Kitchen"}
                            </span>
                            <b>{money(l.qty * l.price)}</b>
                          </div>
                        ))}
                        {o.notes && <p>{o.notes}</p>}
                        <small>Payment by {o.method}</small>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <div className="row flex-wrap">
                {["Kitchen", "Bar"].map((station) => (
                  <button
                    key={station}
                    className="jump ledgerLink"
                    onClick={() => go(station)}
                  >
                    View {station.toLowerCase()} <ArrowRight />
                  </button>
                ))}
              </div>
            </section>
            <section className="card">
              <div className="sectionHead">
                <h3>Table status</h3>
                <button className="jump" onClick={() => go("Tables")}>
                  Manage tables <ArrowRight />
                </button>
              </div>
              <div className="floorGrid">
                {d.tables.map((t: Row) => (
                  <button
                    key={t.id}
                    onClick={() =>
                      go(active.has(t.label) ? "Service" : "Tables")
                    }
                    className={active.has(t.label) ? "occupied" : ""}
                  >
                    <Grid2x2 size={16} />
                    Table {t.label}
                    <small>
                      {!t.available
                        ? "Closed"
                        : active.has(t.label)
                          ? "Active"
                          : "Available"}
                    </small>
                  </button>
                ))}
              </div>
              {!d.tables.length && (
                <p>Add your first table to start taking orders.</p>
              )}
            </section>
          </div>
          <div className="stack min-w-0">
            <section className="card">
              <div className="sectionHead">
                <h3>Menu availability</h3>
                <button className="jump" onClick={() => go("Menu")}>
                  Edit menu
                  <ArrowRight />
                </button>
              </div>
              <div className="dishList">
                {d.items.map((x: Row) => (
                  <div key={x.id}>
                    {x.image ? <img alt="" src={x.image} /> : <Utensils />}
                    <span>
                      <b>{x.name}</b>
                      <small>{money(x.price)}</small>
                    </span>
                    <i className={x.available ? "tag green" : "tag amber"}>
                      {x.available ? "Available" : "Sold out"}
                    </i>
                  </div>
                ))}
              </div>
              {!d.items.length && <p>Add dishes in Menu.</p>}
            </section>
            <section className="card">
              <h3>Service queue</h3>
              {(
                [
                  [ChefHat, "Ready to serve", orders.filter(pickup).length],
                  [BellRing, "Guest requests", d.calls.length],
                ] as const
              ).map(([Icon, title, count]) => (
                <button
                  key={title}
                  className="serviceLine"
                  onClick={() => go("Service")}
                >
                  <Icon size={17} />
                  {title}
                  <b>{count}</b>
                </button>
              ))}
            </section>
          </div>
        </div>
      </>
    );
  return (
    <>
      <div className="card row flex-wrap">
        <CircleCheck size={19} />
        Today’s average receipt{" "}
        <strong>{money(day ? Math.round(day.revenue / day.count) : 0)}</strong>
      </div>
      <article className="card">
        <h3>Daily collections · INR</h3>
        {sales.length ? (
          <ResponsiveContainer height={245} width="100%">
            <BarChart data={sales.slice(-30)}>
              <XAxis dataKey="day" />
              <Tooltip />
              <Bar dataKey="revenue" fill="#ef5418" radius={7} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p>Confirm a payment to see sales here.</p>
        )}
      </article>
      {sales.length > 0 && (
        <article className="card stack">
          <h3>Monthly totals</h3>
          {Object.entries(months)
            .reverse()
            .map(([k, v]) => (
              <p key={k}>
                {k} · {money(v)}
              </p>
            ))}
          <a
            className="jump"
            download="daily-sales.csv"
            href={
              "data:text/csv;charset=utf-8," +
              encodeURIComponent(
                [
                  "Date IST,Paid orders,INR",
                  ...sales.map((x) => [x.day, x.count, x.revenue].join(",")),
                ].join("\n"),
              )
            }
          >
            <Download /> Download daily sales CSV
          </a>
        </article>
      )}
    </>
  );
}
