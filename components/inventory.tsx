"use client";
import { useState, useRef, useEffect, type ReactNode } from "react";
import {
  ChefHat,
  Martini,
  PackagePlus,
  History,
  Search,
  X,
  BookOpen,
  ArrowUpDown,
} from "lucide-react";
import type { Act } from "./live";
import type { Row } from "../lib/db";
import "./inventory.css";

type Props = { d: Row; act: Act };
const units = ["portion", "bottle", "piece", "g", "ml"];
const fmt = (n: number) => n.toLocaleString("en-IN");
function Modal({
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
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="stockDialog"
      ref={ref}
      aria-label={title}
      onCancel={close}
    >
      <div className="stockLine">
        <h3>{title}</h3>
        <button type="button" aria-label="Close" onClick={close}>
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function Amount({
  name,
  label,
  value,
  min = 0,
  blank = false,
}: {
  name: string;
  label: string;
  value?: number;
  min?: number;
  blank?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        inputMode="numeric"
        name={name}
        min={min}
        max={1000000000}
        required={!blank}
        defaultValue={value}
        placeholder={blank ? "Same as regular" : "0"}
      />
    </label>
  );
}
function Edit({
  d,
  act,
  stock: s,
  mode,
  station,
  close,
}: { stock?: Row; mode: string; station: string; close: () => void } & Props) {
  const manager = ["owner", "manager"].includes(d.role);
  const [kind, choose] = useState("Delivery"),
    [retry] = useState(() => crypto.randomUUID());
  const [expected] = useState(s?.balance);
  const links: Row[] = d.recipes.filter((x: Row) => x.stock_id === s?.id);
  const [item, select] = useState(links[0]?.item ?? "");
  const recipe = links.find((x) => x.item === item);
  const variants = d.variants.filter((v: Row) => v.item === item),
    extras = d.extras.filter((v: Row) => v.item === item);
  const title =
    mode === "stock"
      ? "Add stock item"
      : mode === "adjust"
        ? "Adjust stock"
        : mode === "recipe"
          ? "Recipe links"
          : "Low-stock alert";
  return (
    <Modal title={title} close={close}>
      {s && (
        <p>
          <b>{s.name}</b> · {fmt(s.balance)} {s.unit} on hand
        </p>
      )}
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(e.currentTarget));
          const options: Row = {};
          for (const v of [...variants, ...extras])
            if (values[v.id]) options[v.id] = Number(values[v.id]);
          if (
            await act(mode, {
              ...values,
              id: s?.id,
              station,
              retry,
              expected,
              options,
            })
          )
            close();
        }}
      >
        {mode === "stock" ? (
          <>
            <label>
              {station === "bar" ? "Bar" : "Kitchen"} stock name
              <input
                name="name"
                required
                maxLength={90}
                placeholder={station === "bar" ? "House gin" : "Basmati rice"}
              />
            </label>
            <label>
              Unit
              <select name="unit">
                {units.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </label>
            <Amount name="balance" label="Opening quantity" value={0} />
            <Amount name="threshold" label="Alert at or below" value={5} />
            <small>
              After saving, link this stock to one or more menu items to start
              automatic deductions.
            </small>
          </>
        ) : mode === "adjust" ? (
          <>
            <label>
              Movement
              <select
                name="kind"
                value={kind}
                onChange={(e) => choose(e.target.value)}
              >
                <option>Delivery</option>
                <option>Waste</option>
                {manager && <option>Count</option>}
              </select>
            </label>
            <Amount
              name="quantity"
              label={
                (kind === "Count"
                  ? "New physical count"
                  : kind === "Waste"
                    ? "Quantity to remove"
                    : "Quantity to add") +
                " (" +
                s?.unit +
                ")"
              }
              min={kind === "Count" ? 0 : 1}
            />
            <label>
              Note
              <input
                name="note"
                maxLength={180}
                placeholder="Supplier, damage or reason"
              />
            </label>
            {kind === "Count" && (
              <small>
                This replaces the recorded balance. If it changed, reopen this
                form.
              </small>
            )}
          </>
        ) : mode === "threshold" ? (
          <Amount
            name="threshold"
            label="Alert at or below"
            value={s?.threshold}
          />
        ) : (
          <>
            <label>
              Menu item
              <select
                name="item"
                required
                value={item}
                onChange={(e) => select(e.target.value)}
              >
                <option value="">Choose a dish or drink</option>
                {d.items
                  .filter((x: Row) => x.station === station)
                  .map((x: Row) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                      {links.some((l) => l.item === x.id) ? " · linked" : ""}
                    </option>
                  ))}
              </select>
            </label>
            {item && (
              <div className="stack" key={item}>
                <Amount
                  name="amount"
                  label={"Regular serving (" + s?.unit + ")"}
                  value={recipe?.amount ?? 1}
                />
                {variants.map((v: Row) => (
                  <Amount
                    key={v.id}
                    name={v.id}
                    label={v.name + " · total per serving"}
                    value={recipe?.options[v.id]}
                    blank
                  />
                ))}
                {extras.map((v: Row) => (
                  <Amount
                    key={v.id}
                    name={v.id}
                    label={v.name + " · additional quantity"}
                    value={recipe?.options[v.id] ?? 0}
                  />
                ))}
                <small>
                  Use whole units. Each variant uses at least the regular
                  quantity. For an add-on alone, set regular to zero.
                </small>
              </div>
            )}
          </>
        )}
        <button className="btn primary">
          {mode === "recipe" ? "Save recipe" : "Save changes"}
        </button>
        {mode === "recipe" && recipe && (
          <button
            className="btn outlineBtn"
            type="button"
            onClick={async () => {
              if (
                confirm("Stop deducting this stock for the selected item?") &&
                (await act("recipe", { id: s?.id, item, remove: true }))
              )
                close();
            }}
          >
            Unlink selected item
          </button>
        )}
      </form>
    </Modal>
  );
}
export default function Inventory({ d, act }: Props) {
  const manager = ["owner", "manager"].includes(d.role);
  const [station, setStation] = useState(manager ? "kitchen" : d.role),
    [view, setView] = useState("All"),
    [query, search] = useState(""),
    [dialog, edit] = useState<Row>();
  const rows: Row[] = d.stock.filter((x: Row) => x.station === station);
  const status = (x: Row) =>
    x.balance === 0 ? "Empty" : x.balance <= x.threshold ? "Low" : "In stock";
  const linked = (x: Row) => d.recipes.filter((l: Row) => l.stock_id === x.id);
  const match = (x: Row) =>
    x.name.toLowerCase().includes(query.trim().toLowerCase());
  const shown = rows.filter(
    (x) =>
      match(x) &&
      (view === "All" ||
        view === status(x) ||
        (view === "Unlinked" && !linked(x).length)),
  );
  const moves = d.moves.filter((x: Row) => x.station === station && match(x));
  return (
    <section className="inventory stack">
      <div className="stockLine">
        <div className="stockTabs">
          {["kitchen", "bar"]
            .filter((t) => manager || t === station)
            .map((t) => (
              <button
                key={t}
                aria-pressed={t === station}
                onClick={() => {
                  setStation(t);
                  setView("All");
                  search("");
                }}
              >
                {t === "bar" ? <Martini size={17} /> : <ChefHat size={17} />}
                {t === "bar" ? "Bar" : "Kitchen"}
              </button>
            ))}
        </div>
        {manager && (
          <button
            className="btn primary"
            onClick={() => edit({ mode: "stock" })}
          >
            <PackagePlus size={17} />
            Add stock
          </button>
        )}
      </div>
      <div className="stockSummary">
        {["All", "Low", "Empty", "Unlinked"].map((v) => (
          <button
            className="card"
            key={v}
            aria-pressed={v === view}
            onClick={() => setView(v)}
          >
            <small>
              {v === "All" ? "Stock items" : v === "Low" ? "Low stock" : v}
            </small>
            <b>
              {
                rows.filter(
                  (x) =>
                    v === "All" ||
                    status(x) === v ||
                    (v === "Unlinked" && !linked(x).length),
                ).length
              }
            </b>
          </button>
        ))}
      </div>
      <div className="card stockPanel">
        <div className="stockLine">
          <label className="stockSearch">
            <Search size={17} />
            <input
              type="search"
              aria-label="Search stock"
              value={query}
              onChange={(e) => search(e.target.value)}
              placeholder="Search stock"
            />
          </label>
          <button
            className="btn outlineBtn"
            onClick={() => setView(view === "History" ? "All" : "History")}
          >
            <History size={16} />
            {view === "History" ? "On hand" : "History"}
          </button>
        </div>
        {view === "History" ? (
          <>
            <small>
              Latest 100 movements across accessible stations, filtered by
              station and search.
            </small>
            {moves.map((m: Row) => (
              <div key={m.id} className="stockRecord">
                <div>
                  <b>{m.name}</b>
                  <small>
                    {m.kind}
                    {m.order_id
                      ? " #" + m.order_id.slice(0, 6).toUpperCase()
                      : ""}{" "}
                    · {new Date(m.created_at).toLocaleString("en-IN")}
                  </small>
                  {m.note && <small>{m.note}</small>}
                </div>
                <div>
                  <b>
                    {m.delta > 0 ? "+" : ""}
                    {fmt(m.delta)} {m.unit}
                  </b>
                  <small>Balance {fmt(m.balance)}</small>
                </div>
              </div>
            ))}
            {!moves.length && <p>No matching movements.</p>}
          </>
        ) : (
          <>
            {shown.map((x) => (
              <div className="stockRecord" key={x.id}>
                <div>
                  <b>{x.name}</b>
                  <small>
                    {linked(x).length
                      ? linked(x).length + " menu links"
                      : "No automatic deductions"}
                  </small>
                </div>
                <div>
                  <b>
                    {fmt(x.balance)} {x.unit}
                  </b>
                  {manager ? (
                    <button
                      className="stockAlert"
                      onClick={() => edit({ mode: "threshold", id: x.id })}
                    >
                      Alert ≤ {fmt(x.threshold)}
                    </button>
                  ) : (
                    <small>Alert ≤ {fmt(x.threshold)}</small>
                  )}
                </div>
                <span
                  className={
                    "tag " + (status(x) === "In stock" ? "green" : "amber")
                  }
                >
                  {status(x)}
                </span>
                <div className="stockActions">
                  {manager && (
                    <button
                      className="btn outlineBtn"
                      onClick={() => edit({ mode: "recipe", id: x.id })}
                    >
                      <BookOpen size={15} />
                      Recipe
                    </button>
                  )}
                  <button
                    className="btn outlineBtn"
                    onClick={() => edit({ mode: "adjust", id: x.id })}
                  >
                    <ArrowUpDown size={15} />
                    Adjust
                  </button>
                </div>
              </div>
            ))}
            {!shown.length && (
              <p>
                {rows.length
                  ? "No matching stock items."
                  : "No stock yet. Add an item and link its recipe to start tracking."}
              </p>
            )}
          </>
        )}
      </div>
      {dialog && (
        <Edit
          d={d}
          act={act}
          stock={rows.find((x) => x.id === dialog.id)}
          mode={dialog.mode}
          station={station}
          close={() => edit(undefined)}
        />
      )}
    </section>
  );
}
