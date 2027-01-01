"use client";
import { useState } from "react";
import type { Row } from "../lib/db";
import type { Act } from "./live";
import { date, money } from "../lib/client";
import { toast } from "sonner";
import { Code } from "./qr";
export type Props = { d: Row; act: Act };
export function Form({
  action,
  act,
  children,
  extra,
  label = "Save",
}: {
  action: string;
  act: Act;
  children: React.ReactNode;
  extra?: Row;
  label?: string;
}) {
  return (
    <form
      className="row flex-wrap"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = Object.fromEntries(new FormData(form));
        if (action === "item") {
          const file = data.photo as File;
          if (file?.size) {
            const response = await fetch("/api/photo", {
              method: "POST",
              headers: { "x-restaurant": extra?.restaurant },
              body: file,
            });
            if (!response.ok)
              return toast.error("Upload a JPEG, PNG or WebP up to 4 MB");
            data.image = (await response.json()).image;
          }
          delete data.photo;
        }
        if (
          await act(action, {
            ...data,
            ...extra,
            ...(action === "item" ? { veg: data.veg === "yes" } : {}),
          })
        )
          form.reset();
      }}
    >
      {children}
      <button className="btn primary">{label}</button>
    </form>
  );
}
export function Catalogue({ d, act }: Props) {
  const [edit, set] = useState<Row>({});
  return (
    <>
      <div className="card">
        <Form act={act} action="category" label="Add category">
          <input required name="name" placeholder="Category name" />
        </Form>
      </div>
      <section className="card" key={edit.id || "new"}>
        <h3>{edit.id ? "Edit dish" : "New dish"}</h3>
        <Form
          action="item"
          act={async (a, b) => {
            const ok = await act(a, b);
            if (ok) set({});
            return ok;
          }}
          extra={{ id: edit.id, restaurant: d.restaurant.id }}
        >
          <input
            required
            placeholder="Dish name"
            name="name"
            defaultValue={edit.name}
          />
          <select
            required
            name="category"
            defaultValue={edit.category}
            onChange={(event) => {
              const category = event.currentTarget.value;
              const station =
                event.currentTarget.form?.elements.namedItem("station");
              if (!(station instanceof HTMLSelectElement)) return;
              const items = d.items.filter(
                (item: Row) => item.category === category,
              );
              if (
                items.length &&
                items.every((item: Row) => item.station === items[0].station)
              ) {
                station.value = items[0].station;
              } else station.value = edit.station || "kitchen";
            }}
          >
            <option value="">Category</option>
            {d.categories.map((c: Row) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            required
            type="number"
            name="price"
            placeholder="Price ₹"
            min="1"
            defaultValue={edit.price}
          />
          <select
            aria-label="Preparation station"
            name="station"
            defaultValue={edit.station || "kitchen"}
          >
            <option value="kitchen">Kitchen</option>
            <option value="bar">Bar</option>
          </select>
          <select name="veg" defaultValue={edit.veg === false ? "no" : "yes"}>
            <option value="yes">Veg</option>
            <option value="no">Non-veg</option>
          </select>
          <input
            name="description"
            placeholder="Description"
            defaultValue={edit.description}
          />
          <input
            placeholder="Photo URL"
            name="image"
            defaultValue={edit.image}
          />
          {
            <input
              name="photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
            />
          }
        </Form>
        {edit.id && (
          <button className="mt-3" onClick={() => set({})}>
            Cancel edit
          </button>
        )}
      </section>
      {d.items.map((x: Row) => (
        <article className="card" key={x.id}>
          <div className="row flex-wrap">
            {x.image && (
              <img
                className="size-14 object-cover rounded-xl"
                alt=""
                src={x.image}
              />
            )}
            <b className="grow">
              {x.name} · {money(x.price)}
              {d.recipes?.some(
                (l: Row) =>
                  l.item === x.id &&
                  d.stock.find((s: Row) => s.id === l.stock_id)?.balance <
                    l.amount,
              ) && (
                <small className="tag amber">
                  Unavailable · Restock in Inventory
                </small>
              )}
            </b>
            <span className="tag">
              {x.station === "bar" ? "Bar" : "Kitchen"}
            </span>
            <button
              onClick={() => {
                set(x);
                scrollTo(0, 0);
              }}
            >
              Edit
            </button>
            <button
              className="btn outlineBtn"
              onClick={() => act("toggle", { id: x.id })}
            >
              {x.available ? "Mark sold out" : "Restore"}
            </button>
          </div>
          <details>
            <summary>Variants & add-ons</summary>
            {[...d.variants, ...d.extras]
              .filter((o) => o.item === x.id)
              .map((o) => (
                <p key={o.id}>
                  {o.name} +{money(o.price)}
                </p>
              ))}
            <Form action="option" act={act} extra={{ id: x.id }} label="Add">
              <select name="type">
                <option value="variant">Variant</option>
                <option value="addon">Add-on</option>
              </select>
              <input name="name" required placeholder="Name" />
              <input
                name="price"
                required
                type="number"
                min="0"
                placeholder="Extra ₹"
              />
            </Form>
          </details>
        </article>
      ))}
    </>
  );
}
export function Tables({ act, d }: Props) {
  const manage = d.role !== "waiter";
  return (
    <>
      {manage && (
        <Form act={act} action="table" label="Add table">
          <input name="label" required placeholder="Table number" />
        </Form>
      )}
      <div className="tiles">
        {d.tables.map((t: Row) => {
          const href = "/menu?table=" + t.token;
          return (
            <article key={t.id} className="stack card">
              <h3>Table {t.label}</h3>
              <p>
                {d.orders.some(
                  (o: Row) =>
                    o.label === t.label && (!o.paid || o.status !== "Served"),
                )
                  ? "Active"
                  : "Idle"}{" "}
                · {t.available ? "Open" : "Closed"}
              </p>
              {t.available && (
                <>
                  <Code
                    value={location.origin + href}
                    label={"Table " + t.label}
                  />
                  <a
                    className="btn primary"
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open menu / take order
                  </a>
                </>
              )}
              <button
                onClick={() => {
                  if (
                    confirm(
                      "End existing ordering sessions and change availability?",
                    )
                  )
                    void act("availability", { id: t.id });
                }}
              >
                {t.available ? "Close" : "Open"} table
              </button>
              {manage && (
                <button
                  onClick={() => {
                    if (confirm("Invalidate printed QR and end sessions?"))
                      void act("rotate", { id: t.id });
                  }}
                >
                  Replace QR
                </button>
              )}
            </article>
          );
        })}
      </div>
    </>
  );
}
export function Settings({ d, act }: Props) {
  const r = d.restaurant;
  return (
    <>
      <div className="card stack">
        <b>
          {r.plan} · expires {date(r.expires)}
        </b>
        <Form act={act} action="settings">
          <input required name="name" defaultValue={r.name} />
          <input name="logo" placeholder="Logo URL" defaultValue={r.logo} />
          <input
            name="upi"
            placeholder="Merchant UPI ID"
            defaultValue={r.upi}
          />
        </Form>
      </div>
      <section className="card stack">
        <h3>Staff</h3>
        {d.staff.map((m: Row) => (
          <div key={m.user_id} className="row flex-wrap">
            {m.email} · {m.role}
            {d.role === "owner" && m.role !== "owner" && (
              <button onClick={() => act("remove", { id: m.user_id })}>
                Remove
              </button>
            )}
          </div>
        ))}
        {d.role === "owner" && (
          <Form act={act} action="invite" label="Assign role">
            <input
              required
              type="email"
              name="email"
              placeholder="Registered staff email"
            />
            <select name="role">
              {["manager", "waiter", "kitchen", "bar"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </Form>
        )}
      </section>
      <h3>Guest feedback</h3>
      {!d.feedback.length && <p>No reviews yet.</p>}
      {d.feedback.map((x: Row) => (
        <article className="card" key={x.id}>
          {x.rating}/5 · {x.message}
        </article>
      ))}
    </>
  );
}
