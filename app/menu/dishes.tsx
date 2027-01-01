"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Row } from "../../lib/db";
import { money } from "../../lib/client";
import { Plus, Minus, X, ArrowUpRight, Utensils, Sparkles } from "lucide-react";

export type Line = {
  item: string;
  qty: number;
  variant?: string;
  extras: string[];
  price: number;
  name: string;
};
export function Diet({ veg }: { veg: boolean }) {
  return (
    <span className={"diet " + (veg ? "plant" : "animal")}>
      <i />
      {veg ? "Veg" : "Non-veg"}
    </span>
  );
}
export function Quantity({
  qty,
  change,
  name,
}: {
  qty: number;
  change: (n: number) => void;
  name: string;
}) {
  return (
    <div className="qty">
      <button aria-label={"Decrease " + name} onClick={() => change(-1)}>
        <Minus size={16} />
      </button>
      {qty}
      <button
        aria-label={"Increase " + name}
        disabled={qty >= 50}
        onClick={() => change(1)}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}
export function Sheet({
  children,
  close,
  title,
}: {
  children: ReactNode;
  close: () => void;
  title: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className="foodSheet"
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <button className="dismiss" aria-label="Close" onClick={close}>
          <X size={19} />
        </button>
        {children}
      </div>
    </dialog>
  );
}
export function Options({
  item: x,
  d,
  add,
}: {
  item: Row;
  d: Row;
  add: (l: Line) => void;
}) {
  const [variant, pick] = useState(""),
    [extras, toggle] = useState<string[]>([]),
    [qty, set] = useState(1);
  const variants: Row[] = d.variants.filter((v: Row) => v.item === x.id),
    addons: Row[] = d.extras.filter((v: Row) => v.item === x.id);
  const opts = [...variants, ...addons].filter(
    (o) => o.id === variant || extras.includes(o.id),
  );
  const price = opts.reduce((n, o) => n + o.price, x.price);
  return (
    <>
      <div className="sheetBody">
        {x.image && <img src={x.image} alt="" />}
        <Diet veg={x.veg} />
        <h2>{x.name}</h2>
        <p>{x.description}</p>
        {variants.length > 0 && (
          <fieldset>
            <legend>Choose a variation</legend>
            {[{ id: "", name: "Regular", price: 0 }, ...variants].map((o) => (
              <label key={o.id}>
                <input
                  type="radio"
                  name="variant"
                  checked={variant === o.id}
                  onChange={() => pick(o.id)}
                />
                {o.name}
                <span>{o.price ? "+" + money(o.price) : "Included"}</span>
              </label>
            ))}
          </fieldset>
        )}
        {addons.length > 0 && (
          <fieldset>
            <legend>Add extras</legend>
            {addons.map((o) => (
              <label key={o.id}>
                <input
                  type="checkbox"
                  checked={extras.includes(o.id)}
                  onChange={(e) =>
                    toggle(
                      e.target.checked
                        ? [...extras, o.id]
                        : extras.filter((a) => a !== o.id),
                    )
                  }
                />
                {o.name}
                <span>+{money(o.price)}</span>
              </label>
            ))}
          </fieldset>
        )}
      </div>
      <div className="sheetFooter">
        <Quantity
          name={x.name}
          qty={qty}
          change={(n) => set(Math.max(1, qty + n))}
        />
        <button
          className="foodAction"
          onClick={() =>
            add({
              item: x.id,
              name: [x, ...opts].map((o) => o.name).join(" + "),
              variant: variant || undefined,
              extras,
              qty,
              price,
            })
          }
        >
          Add to cart · {money(price * qty)}
        </button>
      </div>
    </>
  );
}
export function Spotlight({
  items,
  open,
}: {
  items: Row[];
  open: (x: Row) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [index, show] = useState(0);
  const slides = items.filter((x) => x.image).slice(0, 3);
  if (!slides.length) return null;
  return (
    <div className="spot">
      <div
        className="slides"
        ref={ref}
        onScroll={(e) => {
          const el = e.currentTarget;
          show(Math.round(el.scrollLeft / el.clientWidth));
        }}
      >
        {slides.map((x, i) => (
          <button
            key={x.id}
            onClick={() => open(x)}
            aria-label={"View " + x.name}
            tabIndex={index === i ? 0 : -1}
          >
            <img src={x.image} alt="" />
            <span>
              <small>
                <Sparkles size={14} />
                Menu spotlight
              </small>
              <strong>{x.name}</strong>
              <b>
                {money(x.price)} <ArrowUpRight size={16} />
              </b>
            </span>
          </button>
        ))}
      </div>
      {slides.length > 1 && (
        <div className="dots">
          {slides.map((s, i) => (
            <button
              key={s.id}
              aria-label={"Show " + s.name}
              aria-pressed={index === i}
              onClick={() => {
                const el = ref.current!;
                el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
export function Dish({
  x,
  open,
  custom,
  add,
  qty,
  change,
}: {
  x: Row;
  open: () => void;
  custom: boolean;
  add: () => void;
  qty: number;
  change: (n: number) => void;
}) {
  return (
    <article className="dishTile">
      <button className="dishInfo" onClick={open}>
        {x.image ? (
          <img loading="lazy" src={x.image} alt="" />
        ) : (
          <span className="blankImg">
            <Utensils />
          </span>
        )}
        <span>
          <Diet veg={x.veg} />
          <strong>{x.name}</strong>
          <span className="desc">{x.description}</span>
          <b>{money(x.price)}</b>
        </span>
      </button>
      <div className="dishBuy">
        {qty && !custom ? (
          <Quantity name={x.name} qty={qty} change={change} />
        ) : (
          <button
            className="addDish"
            aria-label={"Add " + x.name}
            onClick={custom ? open : add}
          >
            Add <Plus size={15} />
          </button>
        )}
      </div>
    </article>
  );
}
