"use client";
import "./menu.css";
import Checkout from "./checkout";
import { useState } from "react";
import { useLive } from "../../components/live";
import { Theme } from "../../components/common";
import { Code } from "../../components/qr";
import { money } from "../../lib/client";
import type { Row } from "../../lib/db";
import {
  Bell,
  Receipt,
  ShoppingBag,
  Search,
  BookOpen,
  ConciergeBell,
  Armchair,
  ArrowRight,
  Leaf,
  Check,
  Star,
  ListFilter,
  Utensils,
  Martini,
  X,
  ChevronLeft,
  Clock3,
} from "lucide-react";
import { Dish, Options, Quantity, Sheet, Spotlight, type Line } from "./dishes";
import { toast } from "sonner";
export default function Menu() {
  const { data: d, act, busy, loading, error } = useLive(true);
  const [search, filter] = useState(""),
    [category, choose] = useState(""),
    [station, selectStation] = useState(""),
    [browsing, browse] = useState(false),
    [veg, restrict] = useState(false),
    [lines, set] = useState<Line[]>([]),
    [page, go] = useState("Menu"),
    [method, pay] = useState("counter"),
    [notes, note] = useState(""),
    [retry, renew] = useState(() => crypto.randomUUID()),
    [detail, show] = useState<Row>(),
    [service, ask] = useState(false),
    [rating, rate] = useState(5);
  if (!d || error) return loading;
  const r = d.restaurant,
    total = lines.reduce((s, l) => s + l.price * l.qty, 0),
    count = lines.reduce((s, l) => s + l.qty, 0);
  const categories: Row[] = d.categories.filter((c: Row) =>
    d.items.some((x: Row) => x.category === c.id),
  );
  const all: Row[] = categories.flatMap((c) =>
    d.items.filter((x: Row) => x.category === c.id),
  );
  const hasStations =
    all.some((x) => x.station === "bar") &&
    all.some((x) => x.station === "kitchen");
  const query = search.trim().toLowerCase();
  const groups = categories
    .map((c) => ({
      id: c.id,
      name: c.name,
      entries: all.filter(
        (x) =>
          x.category === c.id &&
          (!station || x.station === station) &&
          (!veg || x.veg) &&
          [x.name, x.description, c.name]
            .join(" ")
            .toLowerCase()
            .includes(query),
      ),
    }))
    .filter((c) => c.entries.length);
  const sections = groups.filter((c) => !category || c.id === category);
  const selectGroup = (id: string) => {
    choose(id);
    browse(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const navigate = (t: string) => {
    go(t);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const change = (idx: number, delta: number) =>
    set(
      lines
        .map((l, i) =>
          i === idx ? { ...l, qty: Math.min(50, l.qty + delta) } : l,
        )
        .filter((l) => l.qty),
    );
  const add = (l: Line) => {
    const i = lines.findIndex(
      (v) =>
        v.item === l.item &&
        v.variant === l.variant &&
        v.extras.length === l.extras.length &&
        v.extras.every((a) => l.extras.includes(a)),
    );
    if (i >= 0) {
      if (lines[i].qty + l.qty > 50)
        return toast.error("Maximum 50 per selection");
      change(i, l.qty);
    } else set([...lines, l]);
    show(undefined);
  };
  const dish = (x: Row) => {
    const i = lines.findIndex((l) => l.item === x.id);
    return (
      <Dish
        key={x.id}
        x={x}
        open={() => show(x)}
        custom={[...d.variants, ...d.extras].some((o) => o.item === x.id)}
        qty={lines[i]?.qty || 0}
        change={(n) => change(i, n)}
        add={() =>
          add({ item: x.id, qty: 1, price: x.price, name: x.name, extras: [] })
        }
      />
    );
  };
  const action =
    page === "Menu" && total
      ? "View cart"
      : page === "Cart" && total
        ? "Place order"
        : "";
  const place = async () => {
    if (await act("order", { lines, method, notes, retry })) {
      set([]);
      renew(crypto.randomUUID());
      note("");
      pay("counter");
      navigate("Orders");
    }
  };
  const reset = () => {
    filter("");
    choose("");
    restrict(false);
    selectStation("");
  };
  return (
    <main className="food">
      <div className="foodWrap">
        <div className="identity">
          {r.logo ? (
            <img src={r.logo} alt="" />
          ) : (
            <span>
              <ConciergeBell size={25} />
            </span>
          )}
          <h1>{r.name}</h1>
          <b>
            <Armchair size={16} /> Table {d.table}
          </b>
          <Theme />
        </div>
        <fieldset disabled={busy} className="foodMain">
          {page === "Menu" ? (
            <>
              {!station && !category && !veg && !search && (
                <Spotlight items={all} open={show} />
              )}
              <div className="filters">
                <div className="find">
                  <label>
                    <Search size={19} />
                    <input
                      type="search"
                      aria-label="Search dishes"
                      placeholder="Search menu"
                      value={search}
                      onChange={(e) => {
                        filter(e.target.value);
                        choose("");
                        window.scrollTo({ top: 0, behavior: "instant" });
                      }}
                    />
                  </label>
                  <button
                    aria-pressed={veg}
                    onClick={() => {
                      restrict(!veg);
                      selectGroup("");
                    }}
                  >
                    <Leaf size={16} />
                    Veg only{veg && <Check size={13} />}
                  </button>
                </div>
                <div className="courseNav">
                  {hasStations && (
                    <div
                      className="menuScope"
                      role="group"
                      aria-label="Menu type"
                    >
                      {(
                        [
                          ["", "All"],
                          ["kitchen", "Food"],
                          ["bar", "Drinks"],
                        ] as const
                      ).map(([value, label]) => (
                        <button
                          key={label}
                          aria-pressed={station === value}
                          onClick={() => {
                            selectStation(value);
                            selectGroup("");
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    className="browseMenu"
                    aria-haspopup="dialog"
                    onClick={() => browse(true)}
                  >
                    <ListFilter size={16} />
                    Categories
                  </button>
                </div>
              </div>
              {groups.length > 1 && (
                <div className="categoryRow" aria-label="Quick categories">
                  {groups.map((c) => (
                    <button
                      key={c.id}
                      aria-pressed={category === c.id}
                      onClick={() => selectGroup(c.id === category ? "" : c.id)}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              )}
              {sections.map((c) => (
                <section
                  className="courseSection"
                  key={c.id}
                  aria-labelledby={"category-" + c.id}
                >
                  <div className="foodTitle">
                    <h2 id={"category-" + c.id}>{c.name}</h2>
                    <small>
                      {c.entries.length}{" "}
                      {c.entries.length === 1 ? "item" : "items"}
                    </small>
                  </div>
                  <div className="dishGrid">{c.entries.map(dish)}</div>
                </section>
              ))}
              {!sections.length && (
                <div className="foodBox emptyFood">
                  <Search />
                  <h3>No matching items</h3>
                  <button onClick={reset}>Clear filters</button>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="checkPage">
                <button className="back" onClick={() => navigate("Menu")}>
                  <ChevronLeft size={17} />
                  Back to menu
                </button>
                <h2>{page === "Cart" ? "Your cart" : "Your orders"}</h2>
                {page === "Cart" ? (
                  total ? (
                    <>
                      <section className="foodBox">
                        {lines.map((l, i) => (
                          <div key={i} className="cartItem">
                            <div>
                              <strong>{l.name}</strong>
                              <small>{money(l.price)} each</small>
                            </div>
                            <Quantity
                              name={l.name}
                              qty={l.qty}
                              change={(n) => change(i, n)}
                            />
                            <b>{money(l.price * l.qty)}</b>
                          </div>
                        ))}
                        <div className="billTotal">
                          Total <b>{money(total)}</b>
                        </div>
                      </section>
                      <section className="foodBox stack">
                        <label>
                          Cooking instructions
                          <textarea
                            placeholder="Any requests for the kitchen?"
                            value={notes}
                            maxLength={400}
                            onChange={(e) => note(e.target.value)}
                          />
                        </label>
                        <label>
                          Payment method
                          <select
                            value={method}
                            onChange={(e) => pay(e.target.value)}
                          >
                            <option value="counter">Pay at counter</option>
                            {d.online && (
                              <option value={d.online}>
                                {d.online === "simulation"
                                  ? "Online · Local simulation"
                                  : d.online === "razorpay_test"
                                    ? "Razorpay · Test mode"
                                    : "Pay online · Razorpay"}
                              </option>
                            )}
                            {r.upi && <option value="upi">Merchant UPI</option>}
                          </select>
                          {d.online && method === d.online && (
                            <small>
                              Place your order first, then pay in Orders.{" "}
                              {method !== "razorpay" &&
                                "Test only. No money will move."}
                            </small>
                          )}
                        </label>
                      </section>
                      {all
                        .filter(
                          (x) => !lines.some((l) => l.item === x.id) && x.veg,
                        )
                        .sort((a, b) => a.price - b.price)
                        .slice(0, 1)
                        .map((x) => (
                          <section key={x.id}>
                            <h3>Pair it with</h3>
                            {dish(x)}
                          </section>
                        ))}
                    </>
                  ) : (
                    <div className="foodBox emptyFood">
                      <ShoppingBag />
                      Your cart is empty
                      <button onClick={() => navigate("Menu")}>
                        Browse menu
                      </button>
                    </div>
                  )
                ) : (
                  <>
                    {!d.orders.length && (
                      <div className="foodBox emptyFood">
                        <Receipt />
                        No orders yet
                        <button onClick={() => navigate("Menu")}>
                          Browse menu
                        </button>
                      </div>
                    )}
                    {d.orders.map((o: Row) => {
                      const steps = [
                        "New",
                        "Accepted",
                        "Preparing",
                        "Ready",
                        "Served",
                      ];
                      return (
                        <article key={o.id} className="foodBox stack">
                          <div className="billTotal">
                            #{o.id.slice(0, 6).toUpperCase()}
                            <b>{money(o.total)}</b>
                          </div>
                          <strong aria-live="polite" className="currentStatus">
                            <Clock3 size={17} />
                            {o.status === "New" ? "Order sent" : o.status}
                          </strong>
                          {o.kitchen_status && o.bar_status && (
                            <p>
                              Food · {o.kitchen_status}　 Drinks ·{" "}
                              {o.bar_status}
                            </p>
                          )}
                          <div className="progressFood">
                            {steps.map((s, i) => (
                              <span
                                key={s}
                                className={
                                  i <= steps.indexOf(o.status) ? "reached" : ""
                                }
                              >
                                {i ? s : "Sent"}
                              </span>
                            ))}
                          </div>
                          {o.lines.map((l: Row) => (
                            <div key={l.id} className="billTotal">
                              {l.qty} × {l.name}
                              <b>{money(l.qty * l.price)}</b>
                            </div>
                          ))}
                          {["simulation", "razorpay_test", "razorpay"].includes(
                            o.method,
                          ) ? (
                            <Checkout
                              order={o}
                              session={d.session}
                              available={o.method === d.online}
                              refresh={() => act("read")}
                            />
                          ) : (
                            <p>
                              {o.paid
                                ? "Paid"
                                : o.method === "counter"
                                  ? "Pay at counter"
                                  : "Awaiting staff confirmation"}
                            </p>
                          )}
                          {o.method === "upi" && !o.paid && r.upi && (
                            <div>
                              <Code
                                label="UPI"
                                value={
                                  "upi://pay?" +
                                  new URLSearchParams({
                                    pa: r.upi,
                                    pn: r.name,
                                    am: String(o.total),
                                    cu: "INR",
                                    tn: o.id,
                                  })
                                }
                              />
                              <p>{r.upi}</p>
                            </div>
                          )}
                        </article>
                      );
                    })}
                    <form
                      className="foodBox stack"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        if (
                          await act("feedback", {
                            rating,
                            message: new FormData(form).get("message"),
                          })
                        ) {
                          form.reset();
                          rate(5);
                        }
                      }}
                    >
                      <h3>How was your visit?</h3>
                      <div className="stars">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            type="button"
                            key={n}
                            aria-label={n + " stars"}
                            aria-pressed={rating === n}
                            onClick={() => rate(n)}
                          >
                            <Star
                              fill={n <= rating ? "currentColor" : "none"}
                            />
                          </button>
                        ))}
                      </div>
                      <textarea
                        name="message"
                        maxLength={500}
                        placeholder="Share feedback"
                      />
                      <button className="foodAction">Send feedback</button>
                    </form>
                  </>
                )}
              </div>
            </>
          )}
        </fieldset>
      </div>
      <div className="foodDock">
        {action && (
          <button
            className="foodAction cartBar"
            disabled={busy}
            onClick={() => (page === "Menu" ? navigate("Cart") : place())}
          >
            <span>
              {count} {count === 1 ? "item" : "items"} · {money(total)}
            </span>
            {busy ? "Please wait…" : action}
            <ArrowRight size={18} />
          </button>
        )}
        <div className="foodNav">
          {(
            [
              ["Menu", BookOpen],
              ["Orders", Receipt],
              ["Service", Bell],
              ["Cart", ShoppingBag],
            ] as const
          ).map(([t, Icon]) => (
            <button
              key={t}
              aria-current={page === t ? "page" : undefined}
              onClick={() => (t === "Service" ? ask(true) : navigate(t))}
            >
              <Icon size={21} />
              {t}
              {t === "Cart" && count > 0 && <b>{count}</b>}
            </button>
          ))}
        </div>
      </div>
      {browsing && (
        <Sheet title="Menu categories" close={() => browse(false)}>
          <div className="sheetBody coursePicker">
            <h2>Categories</h2>
            <button
              onClick={() => {
                reset();
                selectGroup("");
              }}
            >
              Full menu <span>{all.length}</span>
            </button>
            {categories.map((c) => {
              const entries = all.filter((x) => x.category === c.id);
              const Icon = entries.every((x) => x.station === "bar")
                ? Martini
                : Utensils;
              return (
                <button
                  key={c.id}
                  aria-pressed={c.id === category}
                  onClick={() => {
                    filter("");
                    selectStation("");
                    selectGroup(c.id);
                  }}
                >
                  <Icon size={17} />
                  {c.name}
                  <span>{entries.length}</span>
                </button>
              );
            })}
          </div>
        </Sheet>
      )}
      {detail && (
        <Sheet title={detail.name} close={() => show(undefined)}>
          <Options item={detail} d={d} add={add} />
        </Sheet>
      )}
      {service && (
        <Sheet title="Table service" close={() => ask(false)}>
          <div className="sheetBody stack">
            <h2>Table service</h2>
            <p>
              Table {d.table} · {r.name}
            </p>
            {(["Assistance", "Bill"] as const).map((kind) => (
              <button
                key={kind}
                className="request"
                disabled={busy}
                onClick={async () => {
                  if (await act("call", { kind })) {
                    ask(false);
                    toast.success(
                      kind === "Bill" ? "Bill requested" : "Waiter called",
                    );
                  }
                }}
              >
                {kind === "Bill" ? <Receipt /> : <Bell />}
                {kind === "Bill" ? "Request bill" : "Call waiter"}
                <ArrowRight size={17} />
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </main>
  );
}
