import { useState } from "react";
import {
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import {
  ArrowUpRight,
  Store,
  IndianRupee,
  CreditCard,
  Timer,
} from "lucide-react";
import type { Row } from "../../lib/db";
import { money } from "../../lib/client";
export const active = (r: Row) => r.valid && r.state === "active";
export const dayKey = (date: Date) =>
  date.toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
export const compactDate = (time: string) =>
  new Date(time).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
export const priceLabel = (p: Row) =>
  p.price == null ? "Custom" : money(p.price);
export function Metrics({
  rows,
  go,
}: {
  rows: Row[];
  go: (page: string, filter?: string) => void;
}) {
  const paid = rows.filter((r) => active(r) && r.paid),
    trial = rows.filter((r) => active(r) && !r.paid);
  const cards = [
    {
      name: "Restaurants",
      value: rows.length,
      icon: Store,
      hint: rows.filter(active).length + " live",
      page: "Restaurants",
    },
    {
      name: "Monthly recurring revenue",
      value: money(paid.reduce((s, r) => s + (r.price || 0), 0)),
      icon: IndianRupee,
      hint: "Current list prices · excludes custom",
      page: "Subscriptions",
      filter: "Paid",
    },
    {
      name: "Paid subscriptions",
      value: paid.length,
      icon: CreditCard,
      hint: "Active accounts",
      page: "Subscriptions",
      filter: "Paid",
    },
    {
      name: "Free trials",
      value: trial.length,
      icon: Timer,
      hint: "Active trials",
      page: "Subscriptions",
      filter: "Trial",
    },
  ];
  return (
    <div className="adminMetrics">
      {cards.map(({ name, value, icon: Icon, hint, page, filter }) => (
        <button key={name} className="card" onClick={() => go(page, filter)}>
          <span>
            <i>
              <Icon size={18} />
            </i>
            {name}
          </span>
          <strong>{value}</strong>
          <small>{hint}</small>
        </button>
      ))}
    </div>
  );
}
const shades = ["#f26329", "#368478", "#5a72cd", "#c79044"];
export function Analytics({
  d,
  full,
  inspect,
}: {
  d: Row;
  full: boolean;
  inspect: (r: Row) => void;
}) {
  const [days, period] = useState(7),
    [metric, choose] = useState("Orders");
  const rows: Row[] = d.restaurants;
  const counts = new Map<string, number>();
  if (metric === "Orders")
    for (const a of d.activity) counts.set(a.day, a.orders);
  else
    for (const r of rows) {
      const day = dayKey(new Date(r.created_at));
      counts.set(day, (counts.get(day) || 0) + 1);
    }
  const end = new Date(d.asOf);
  const points = Array.from({ length: days }, (_, i) => {
    const date = new Date(end.getTime() - (days - i - 1) * 86400000);
    return {
      day: date.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        timeZone: "Asia/Kolkata",
      }),
      count: counts.get(dayKey(date)) || 0,
    };
  });
  const total = points.reduce((sum, x) => sum + x.count, 0);
  const live = rows.filter(active);

  const mix = d.plans.map((p: Row, i: number) => {
    const count = live.filter((r) => r.plan === p.name).length;
    const earlier = d.plans.slice(0, i).map((plan: Row) => plan.name);
    const start =
      (live.filter((r) => earlier.includes(r.plan)).length * 100) /
      (live.length || 1);
    const offset = start + (100 * count) / (live.length || 1);
    return { name: p.name, count, color: shades[i % 4], start, end: offset };
  });
  return (
    <>
      <div className="adminCharts">
        <section className="card">
          <div className="sectionHead">
            <h3>Platform activity</h3>
            <select
              aria-label="Date range"
              value={days}
              onChange={(e) => period(Number(e.target.value))}
            >
              {[7, 30, 90].map((n) => (
                <option key={n} value={n}>
                  Last {n} days
                </option>
              ))}
            </select>
          </div>
          <div className="plotHeading">
            <b>{total.toLocaleString("en-IN")}</b>
            <select
              aria-label="Activity metric"
              value={metric}
              onChange={(e) => choose(e.target.value)}
            >
              <option>Orders</option>
              <option>New restaurants</option>
            </select>
          </div>
          <div className="adminPlot">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={points}
                margin={{ top: 8, right: 22, bottom: 0, left: 0 }}
              >
                <defs>
                  <linearGradient id="rise" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fa6a25" stopOpacity=".3" />
                    <stop
                      offset="100%"
                      stopColor="#fa6a25"
                      stopOpacity=".015"
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="var(--border)"
                  strokeDasharray="4 5"
                  vertical={false}
                />
                <XAxis
                  dataKey="day"
                  tickLine={false}
                  axisLine={false}
                  minTickGap={18}
                  tickMargin={10}
                  fontSize={11}
                  stroke="var(--muted)"
                />
                <YAxis
                  width={34}
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                  stroke="var(--muted)"
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--panel)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="count"
                  name={metric}
                  stroke="#eb591c"
                  strokeWidth={3}
                  fill="url(#rise)"
                  isAnimationActive={false}
                  dot={
                    days === 7
                      ? { r: 4, strokeWidth: 2, fill: "var(--panel)" }
                      : false
                  }
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card">
          <h3>Plan distribution</h3>
          <p className="caption">Live restaurants, including trials</p>
          <div
            className="planRing"
            style={{
              background: live.length
                ? "conic-gradient(" +
                  mix
                    .filter((p: Row) => p.count)
                    .map(
                      (p: Row) => p.color + " " + p.start + "% " + p.end + "%",
                    )
                    .join(",") +
                  ")"
                : "var(--border)",
            }}
          >
            <div>
              <b>{live.length}</b>
              <small>Live</small>
            </div>
          </div>
          <div className="planLegend">
            {mix.map((p: Row) => (
              <span key={p.name}>
                <i style={{ background: p.color }} />
                {p.name}
                <b>{p.count}</b>
              </span>
            ))}
          </div>
        </section>
      </div>
      {full && (
        <section className="card">
          <h3>Top restaurants</h3>
          <p className="caption">All-time orders across all account states</p>
          {[...rows]
            .sort((a, b) => b.usage_count - a.usage_count)
            .slice(0, 10)
            .map((r, i) => (
              <button
                key={r.id}
                className="rankLine"
                onClick={() => inspect(r)}
              >
                <small>{i + 1}</small>
                <strong>{r.name}</strong>
                {r.usage_count} orders
                <ArrowUpRight size={16} />
              </button>
            ))}
          {!rows.length && <p className="empty">No restaurants yet</p>}
        </section>
      )}
    </>
  );
}
