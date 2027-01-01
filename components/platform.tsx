"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  LayoutDashboard,
  Store,
  CreditCard,
  ChartNoAxesCombined,
  Inbox,
  ScrollText,
  PanelLeft,
  LogOut,
  ShieldCheck,
  X,
  ChevronRight,
  Search,
  ChevronLeft,
  CalendarClock,
  Clock3,
  Mail,
  Settings2,
  Check,
  CalendarDays,
  ArrowUpRight,
} from "lucide-react";
import { api } from "../lib/client";
import type { Props } from "./manage";
import type { Row } from "../lib/db";
import { Logo, Theme } from "./common";
import {
  Metrics,
  Analytics,
  active,
  compactDate,
  priceLabel,
} from "./admin/analytics";
import { EditorPanel, type Editor } from "./admin/editor";
import "./admin/platform.css";
const sections = [
  {
    label: "Platform",
    items: [
      ["Overview", LayoutDashboard],
      ["Restaurants", Store],
      ["Subscriptions", CreditCard],
      ["Analytics", ChartNoAxesCombined],
    ],
  },
  {
    label: "Operations",
    items: [
      ["Inbox", Inbox],
      ["Audit log", ScrollText],
    ],
  },
] as const;
const stamp = (time: string) =>
  new Date(time).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
function auditLabel(l: Row, rows: Row[]) {
  const restaurant = rows.find((r) => r.id === l.restaurant_id);
  if (restaurant) return restaurant.name;
  try {
    const info = JSON.parse(l.subject);
    return (
      [
        rows.find((r) => r.id === info?.id)?.name,
        info?.state,
        info?.plan,
        info?.name,
        info?.price,
      ]
        .filter((v) => v != null)
        .join(" · ") || "Platform"
    );
  } catch {
    return "Platform";
  }
}
export default function Platform({ d, act, busy }: Props & { busy: boolean }) {
  const router = useRouter();
  const [page, select] = useState("Overview"),
    [fold, collapse] = useState(false),
    [query, search] = useState(""),
    [filter, choose] = useState("All"),
    [sort, sortBy] = useState("Newest"),
    [offset, move] = useState(0),
    [editor, edit] = useState<Editor>();
  const rows: Row[] = d.restaurants;
  const overview = page === "Overview",
    subscriptions = page === "Subscriptions";
  const go = (next: string, status = "All") => {
    select(next);
    choose(status);
    search("");
    move(0);
    sortBy(next === "Subscriptions" ? "Expiry" : "Newest");
    if (window.innerWidth <= 800) collapse(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const inspect = (record: Row) => edit({ kind: "restaurant", record });
  const soon = (r: Row) =>
    active(r) && Date.parse(r.expires) - Date.parse(d.asOf) <= 7 * 86400000;
  const pending = rows.filter((r) => r.state === "pending").length;
  const filters: Record<string, (r: Row) => boolean> = {
    All: () => true,
    Live: active,
    Pending: (r) => r.state === "pending",
    Suspended: (r) => r.state === "suspended",
    Paid: (r) => active(r) && r.paid,
    Trial: (r) => active(r) && !r.paid,
    Expired: (r) => !r.valid,
    "Expiring soon": soon,
  };
  const match = (...values: string[]) =>
    values.join(" ").toLowerCase().includes(query.trim().toLowerCase());
  const matches = rows.filter(
    (r) => filters[filter](r) && match(r.name, r.owner, r.plan, r.id),
  );
  if (sort === "Expiry")
    matches.sort((a, b) => Date.parse(a.expires) - Date.parse(b.expires));
  if (sort === "Orders") matches.sort((a, b) => b.usage_count - a.usage_count);
  if (sort === "Name") matches.sort((a, b) => a.name.localeCompare(b.name));
  const start = Math.min(
    offset,
    Math.max(0, Math.floor((matches.length - 1) / 10) * 10),
  );
  const visible = overview
    ? rows.slice(0, 5)
    : matches.slice(start, start + 10);
  const tasks = [
    {
      label: "Pending approval",
      count: pending,
      icon: Clock3,
      page: "Restaurants",
      filter: "Pending",
    },
    {
      label: "Expiring in 7 days",
      count: rows.filter(soon).length,
      icon: CalendarClock,
      page: "Subscriptions",
      filter: "Expiring soon",
    },
    {
      label: "Open requests",
      count: d.requests.length,
      icon: Mail,
      page: "Inbox",
      filter: "All",
    },
  ];
  const searchBox = (
    <label className="adminFind">
      <Search size={17} />
      <input
        type="search"
        placeholder={
          page === "Inbox"
            ? "Search requests"
            : page === "Audit log"
              ? "Search events"
              : "Restaurant, owner or plan"
        }
        aria-label="Search"
        value={query}
        onChange={(e) => {
          search(e.target.value);
          move(0);
        }}
      />
    </label>
  );
  const logs = d.logs.filter((l: Row) =>
    match(l.action, l.actor_email, l.subject, auditLabel(l, rows)),
  );
  const requests = d.requests.filter((r: Row) => match(r.email, r.message));
  return (
    <div className={"dash platformShell" + (fold ? " fold" : "")}>
      {fold && (
        <button
          className="shade"
          aria-label="Close navigation"
          onClick={() => collapse(false)}
        />
      )}
      <aside>
        <div className="brandline">
          <Logo />
          <button aria-label="Close sidebar" onClick={() => collapse(false)}>
            <X />
          </button>
        </div>
        {sections.map((g) => (
          <div key={g.label}>
            <small>{g.label}</small>
            {g.items.map(([label, Icon]) => {
              const count =
                label === "Restaurants"
                  ? pending
                  : label === "Inbox"
                    ? d.requests.length
                    : 0;
              return (
                <button
                  key={label}
                  title={label}
                  aria-label={label}
                  className="navlink"
                  aria-current={page === label ? "page" : undefined}
                  onClick={() => go(label)}
                >
                  <Icon />
                  <span>{label}</span>
                  {count > 0 && <b>{count}</b>}
                </button>
              );
            })}
          </div>
        ))}
        <div className="sideBottom">
          <a className="navlink" title="Restaurant dashboard" href="/dashboard">
            <Store />
            <span>Restaurant view</span>
          </a>
          <button
            title="Sign out"
            className="navlink"
            onClick={async () => {
              await api("logout");
              router.replace("/");
            }}
          >
            <LogOut />
            <span>Sign out</span>
          </button>
        </div>
      </aside>
      <main>
        <div className="topline">
          <button aria-label="Toggle sidebar" onClick={() => collapse(!fold)}>
            <PanelLeft size={19} />
          </button>
          <div className="venue">
            <ShieldCheck size={19} />
            <strong>Super admin</strong>
          </div>
          <div className="grow" />
          <span className="live">Database connected</span>
          <Theme />
          <button
            aria-label="Open inbox"
            className="inboxIcon"
            onClick={() => go("Inbox")}
          >
            <Inbox size={19} />
            {d.requests.length > 0 && <i />}
          </button>
        </div>
        <div className="workspace adminSpace">
          <div className="pageHead">
            <div>
              <h2>{overview ? "Platform overview" : page}</h2>
              <p>
                <CalendarDays size={15} />
                {new Date(d.asOf).toLocaleDateString("en-IN", {
                  timeZone: "Asia/Kolkata",
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </p>
            </div>
            {overview && (
              <button className="btn primary" onClick={() => go("Restaurants")}>
                Manage restaurants <ArrowUpRight size={16} />
              </button>
            )}
          </div>
          {(overview || page === "Analytics") && (
            <>
              <Metrics rows={rows} go={go} />
              <Analytics d={d} full={!overview} inspect={inspect} />
            </>
          )}
          {overview && (
            <section className="adminTasks">
              {tasks.map((t) => (
                <button
                  className="card"
                  key={t.label}
                  onClick={() => go(t.page, t.filter)}
                >
                  <t.icon size={18} />
                  {t.label}
                  <b>{t.count}</b>
                  <ChevronRight size={16} />
                </button>
              ))}
            </section>
          )}
          {subscriptions && (
            <>
              <div className="sectionHead">
                <h3>Plan pricing</h3>
                <small>Monthly · INR</small>
              </div>
              <div className="planCards">
                {d.plans.map((p: Row) => (
                  <button
                    className="card"
                    key={p.name}
                    onClick={() => edit({ kind: "price", record: p })}
                  >
                    <span>
                      {p.name}
                      <Settings2 size={17} />
                    </span>
                    <strong>{priceLabel(p)}</strong>
                    <small>
                      {
                        rows.filter(
                          (r) => active(r) && r.paid && r.plan === p.name,
                        ).length
                      }{" "}
                      active paid
                    </small>
                  </button>
                ))}
              </div>
              <p className="caption">
                List prices determine estimated recurring revenue. Custom prices
                are excluded. Record renewals after verifying payment.
              </p>
            </>
          )}
          {(overview || subscriptions || page === "Restaurants") && (
            <section className="card directory">
              <div className="sectionHead">
                <h3>
                  {overview
                    ? "Latest restaurants"
                    : subscriptions
                      ? "Subscription management"
                      : "Restaurant directory"}
                </h3>
                {overview ? (
                  <button className="jump" onClick={() => go("Restaurants")}>
                    View all <ArrowRight />
                  </button>
                ) : (
                  <small>{matches.length} results</small>
                )}
              </div>
              {!overview && (
                <div className="adminFilters">
                  {searchBox}
                  <select
                    aria-label="Status filter"
                    value={filter}
                    onChange={(e) => {
                      choose(e.target.value);
                      move(0);
                    }}
                  >
                    {Object.keys(filters).map((f) => (
                      <option key={f} value={f}>
                        {f === "All" ? "All statuses" : f}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Sort restaurants"
                    value={sort}
                    onChange={(e) => {
                      sortBy(e.target.value);
                      move(0);
                    }}
                  >
                    {["Newest", "Expiry", "Orders", "Name"].map((s) => (
                      <option key={s} value={s}>
                        Sort by {s.toLowerCase()}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="adminRow columnNames">
                <span>Restaurant</span>
                <span>Account</span>
                <span>Plan</span>
                <span>Expires</span>
                <span>Orders</span>
              </div>
              {visible.map((r) => (
                <button
                  key={r.id}
                  className="adminRow"
                  onClick={() => inspect(r)}
                >
                  <span className="restaurantName">
                    <i>{r.name.slice(0, 1).toUpperCase()}</i>
                    <span>
                      <strong>{r.name}</strong>
                      <small>{r.owner}</small>
                    </span>
                  </span>
                  <span className={"accountBadge " + r.state}>{r.state}</span>
                  <span>
                    {r.plan}
                    <small>
                      {!r.valid ? "Expired" : r.paid ? "Paid" : "Free trial"}
                    </small>
                    <small
                      className={
                        "compactExpiry " + (!r.valid ? "dangerText" : "")
                      }
                    >
                      {r.valid ? "Ends " : "Ended "}
                      {compactDate(r.expires)}
                    </small>
                  </span>
                  <span className={!r.valid ? "dangerText" : ""}>
                    {compactDate(r.expires)}
                    {soon(r) && <small>Expiring soon</small>}
                  </span>
                  <span>{r.usage_count.toLocaleString("en-IN")}</span>
                  <ChevronRight size={16} />
                </button>
              ))}
              {!visible.length && (
                <p className="empty">No matching restaurants</p>
              )}
              {!overview && matches.length > 10 && (
                <div className="adminPager">
                  <button
                    aria-label="Previous page"
                    disabled={!start}
                    onClick={() => move(start - 10)}
                  >
                    <ChevronLeft />
                  </button>
                  {start + 1}–{Math.min(start + 10, matches.length)} of{" "}
                  {matches.length}
                  <button
                    aria-label="Next page"
                    disabled={start + 10 >= matches.length}
                    onClick={() => move(start + 10)}
                  >
                    <ChevronRight />
                  </button>
                </div>
              )}
            </section>
          )}
          {page === "Inbox" && (
            <section className="card stack">
              <div className="sectionHead">
                <h3>Demo & support requests</h3>
                {searchBox}
              </div>
              {requests.map((x: Row) => (
                <article className="adminRequest" key={x.id}>
                  <div>
                    <strong>{x.email}</strong>
                    <small>{stamp(x.created_at)}</small>
                    <p>{x.message}</p>
                  </div>
                  <button
                    disabled={busy}
                    className="btn outlineBtn"
                    onClick={() => act("resolve", { id: x.id })}
                  >
                    <Check size={16} />
                    Resolve
                  </button>
                </article>
              ))}
              {!requests.length && (
                <p className="empty">
                  {query ? "No matching requests" : "No open requests"}
                </p>
              )}
            </section>
          )}
          {page === "Audit log" && (
            <section className="card stack">
              <div className="sectionHead">
                <h3>Latest 60 events</h3>
                {searchBox}
              </div>
              {logs.map((l: Row) => (
                <div key={l.id} className="adminLog">
                  <strong>{l.action}</strong>
                  <span>{auditLabel(l, rows)}</span>
                  <span>{l.actor_email || "Guest"}</span>
                  <small>{stamp(l.created_at)} IST</small>
                </div>
              ))}
              {!logs.length && <p className="empty">No matching events</p>}
            </section>
          )}
        </div>
      </main>
      {editor && (
        <EditorPanel
          editor={editor}
          d={d}
          act={act}
          busy={busy}
          close={() => edit(undefined)}
        />
      )}
    </div>
  );
}
