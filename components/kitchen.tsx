"use client";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  BellRing,
  Check,
  ChefHat,
  Martini,
  CircleCheck,
  CirclePlay,
  Clock3,
  CookingPot,
  Maximize2,
  Minimize2,
  Search,
  StickyNote,
  Timer,
  Volume2,
  VolumeX,
  X,
  HandPlatter,
  History,
  TriangleAlert,
} from "lucide-react";
import type { Row } from "../lib/db";
import type { Props } from "./manage";
import "./kitchen.css";

const stages = [
  {
    name: "New orders",
    icon: BellRing,
    tone: "incoming",
    statuses: ["New"],
    empty: "Waiting for orders",
  },
  {
    name: "In progress",
    icon: CookingPot,
    tone: "cooking",
    statuses: ["Accepted", "Preparing"],
    empty: "Nothing in preparation",
  },
  {
    name: "Ready",
    icon: HandPlatter,
    tone: "pickup",
    statuses: ["Ready"],
    empty: "Nothing to collect",
  },
];
const actions = {
  New: { label: "Accept", icon: ArrowRight },
  Accepted: { label: "Start preparing", icon: CirclePlay },
  Preparing: { label: "Mark ready", icon: Check },
  Ready: { label: "Mark served", icon: HandPlatter },
};
const time = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "numeric",
  minute: "2-digit",
});
const pad = (n: number) => String(n).padStart(2, "0");
function elapsed(seconds: number) {
  return [
    seconds >= 3600 ? Math.floor(seconds / 3600) : null,
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .filter((n): n is number => n !== null)
    .map(pad)
    .join(":");
}
function itemCount(o: Row) {
  const count = o.lines.reduce((n: number, l: Row) => n + l.qty, 0);
  return count + " " + (count === 1 ? "item" : "items");
}
function Contents({ order }: { order: Row }) {
  return (
    <>
      <ul className="prepList">
        {order.lines.map((l: Row) => (
          <li key={l.id}>
            <b>{l.qty}×</b>
            <span>{l.name}</span>
          </li>
        ))}
      </ul>
      {order.notes && (
        <div className="prepNote">
          <StickyNote size={17} />
          <span>{order.notes}</span>
        </div>
      )}
    </>
  );
}
function Ticket({
  order: o,
  now,
  act,
  d,
}: { order: Row; now: number } & Props) {
  const seconds = Math.max(
    0,
    Math.floor((now - Date.parse(o.created_at)) / 1000),
  );
  const late = o.status === "New" && seconds >= 180;
  const next = actions[o.status as keyof typeof actions];
  return (
    <article className={"prepTicket" + (late ? " overdue" : "")}>
      <div className="prepTop">
        <div>
          <h4>Table {o.label}</h4>
          <small>
            #{o.id.slice(0, 6).toUpperCase()} ·{" "}
            {time.format(new Date(o.created_at))}
          </small>
        </div>
        <span className="prepTimer" title="Time since order was placed">
          <Timer size={16} />
          {elapsed(seconds)}
        </span>
      </div>
      {late && (
        <div className="lateLabel">
          <TriangleAlert size={16} />
          Awaiting acceptance
        </div>
      )}
      {["Accepted", "Preparing"].includes(o.status) && (
        <div className="prepStage">
          <span />
          {o.status}
        </div>
      )}
      <Contents order={o} />
      {o.status === "Ready" && (d.role === "kitchen" || d.role === "bar") ? (
        <div className="awaitPickup">
          <CircleCheck size={18} />
          Awaiting pickup
        </div>
      ) : (
        <button
          className="advance"
          onClick={() =>
            act("advance", { id: o.id, status: o.status, station: o.station })
          }
        >
          {d.station === "bar" && o.status === "Accepted"
            ? "Start mixing"
            : next.label}
          <next.icon size={18} />
        </button>
      )}
    </article>
  );
}
export function Kitchen({
  d,
  act,
  now,
  sound,
  toggleSound,
}: Props & { now: number; sound: boolean; toggleSound: () => Promise<void> }) {
  const bar = d.station === "bar";
  const [focus, expand] = useState(false),
    [search, find] = useState(""),
    [filter, choose] = useState(-1);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") expand(false);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  const term = search.trim().toLowerCase();
  const matches = (o: Row) =>
    [
      "table " + o.label,
      "#" + o.id.slice(0, 6),
      o.notes,
      ...o.lines.map((x: Row) => x.name),
    ]
      .join(" ")
      .toLowerCase()
      .includes(term);
  const orders: Row[] = d.orders;
  const active = orders.filter((o) => o.status !== "Served").reverse();
  const served = orders
    .filter((o) => o.status === "Served" && matches(o))
    .slice(0, 10);
  const lanes = stages.map((stage) => ({
    ...stage,
    tickets: active.filter((o) => stage.statuses.includes(o.status)),
  }));
  const hiddenNew = lanes[0].tickets.filter(
    (o) => filter > 0 || !matches(o),
  ).length;
  const clear = () => {
    find("");
    choose(-1);
  };
  return (
    <section className={"kds" + (focus ? " focused" : "")}>
      <div className="prepTools">
        <div className="prepIntro">
          <h2>{bar ? "Bar display" : "Kitchen display"}</h2>
          <p>
            <Clock3 size={15} />
            {time.format(now)} <span>·</span> {active.length} active{" "}
            {active.length === 1 ? "ticket" : "tickets"}
          </p>
        </div>
        <div className="prepControls">
          <label className="prepFind">
            <Search size={17} />
            <input
              type="search"
              placeholder={
                bar ? "Table, drink or ticket" : "Table, dish or ticket"
              }
              aria-label={bar ? "Search bar tickets" : "Search kitchen tickets"}
              value={search}
              onChange={(e) => find(e.target.value)}
            />
          </label>
          <button
            className="soundBtn"
            aria-pressed={sound}
            aria-label="Ticket sounds"
            onClick={toggleSound}
          >
            {sound ? <Volume2 /> : <VolumeX />}
            <span>Sound {sound ? "on" : "off"}</span>
          </button>
          <button
            onClick={() => expand(!focus)}
            aria-label={focus ? "Exit focus mode" : "Focus mode"}
            title={focus ? "Exit focus mode (Esc)" : "Focus mode"}
          >
            {focus ? <Minimize2 /> : <Maximize2 />}
          </button>
        </div>
      </div>
      <div className="prepFilters">
        {["All", "New", bar ? "Mixing" : "Cooking", "Ready"].map((t, i) => (
          <button
            key={t}
            aria-pressed={filter === i - 1}
            onClick={() => {
              choose(i - 1);
              window.scrollTo({ top: 0, behavior: "instant" });
            }}
          >
            {t} <b>{i ? lanes[i - 1].tickets.length : active.length}</b>
          </button>
        ))}
      </div>
      {hiddenNew > 0 && (
        <button className="newNotice" onClick={clear}>
          <BellRing size={17} />
          {hiddenNew} new {hiddenNew === 1 ? "ticket" : "tickets"} outside this
          view · Show all
        </button>
      )}
      {filter !== -1 && (
        <button className="allStages" onClick={clear}>
          <X size={16} />
          Show all stages
        </button>
      )}
      <div className={"prepBoard" + (filter !== -1 ? " singleLane" : "")}>
        {lanes.map(({ name, tone, icon: Icon, tickets, empty }, i) => {
          if (filter !== -1 && filter !== i) return null;
          const visible = tickets.filter(matches);
          return (
            <section className={"prepLane " + tone} key={tone}>
              <button
                className="laneHead"
                onClick={() => choose(filter === i ? -1 : i)}
                aria-pressed={filter === i}
                title={filter === i ? "Show all stages" : "Show only " + name}
              >
                {bar && i === 1 ? <Martini size={20} /> : <Icon size={20} />}
                {name}
                <b aria-live="polite">{visible.length}</b>
              </button>
              {visible.length ? (
                <div className="prepCards">
                  {visible.map((o) => (
                    <Ticket key={o.id} order={o} d={d} act={act} now={now} />
                  ))}
                </div>
              ) : (
                <div className="laneEmpty">
                  <Icon size={28} />
                  {term ? "No matching tickets" : empty}
                </div>
              )}
            </section>
          );
        })}
      </div>
      {served.length > 0 && (
        <section className="servedList">
          <h3>
            <History size={18} />
            Recently served
          </h3>
          {served.map((o) => (
            <details key={o.id}>
              <summary>
                <span>Table {o.label}</span>
                <small>#{o.id.slice(0, 6).toUpperCase()}</small>
                <span>{itemCount(o)}</span>
                <small>Ordered {time.format(new Date(o.created_at))}</small>
                <b>
                  <Check size={15} /> Served
                </b>
              </summary>
              <Contents order={o} />
            </details>
          ))}
        </section>
      )}
      {!active.length && !served.length && !term && (
        <p className="prepWaiting">
          {bar ? <Martini /> : <ChefHat />}
          {bar
            ? "New drink orders will appear automatically."
            : "New orders will appear automatically."}
        </p>
      )}
    </section>
  );
}
