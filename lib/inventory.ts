import { z } from "zod";
import type { Query, Row } from "./db";
import { HttpError } from "./http";
const id = z.uuid(),
  quantity = z.coerce.number().int().min(0).max(1000000000);
const station = z.enum(["kitchen", "bar"]);
function requireStock(
  ok: unknown,
  message = "Stock item not found",
): asserts ok {
  if (!ok) throw new HttpError(409, message);
}
export async function inventory(q: Query, role: string) {
  const scope = ["owner", "manager"].includes(role) ? null : role;
  if (scope && !["kitchen", "bar"].includes(scope)) return {};
  const stock = await q(
    "select * from stock where ($1::text is null or station=$1) order by lower(name)",
    [scope],
  );
  const recipes = await q(
    "select r.* from recipes r join stock s on s.id=r.stock_id where ($1::text is null or s.station=$1)",
    [scope],
  );
  const moves = await q(
    "select m.*,s.name,s.unit,s.station from stock_moves m join stock s on s.id=m.stock_id where ($1::text is null or s.station=$1) order by m.id desc limit 100",
    [scope],
  );
  return { stock, recipes, moves };
}
export async function changeStock(
  q: Query,
  r: string,
  role: string,
  actor: string,
  b: Row,
) {
  const manager = ["owner", "manager"].includes(role);
  if (!manager && !(b.action === "adjust" && ["kitchen", "bar"].includes(role)))
    throw new HttpError(403, "Access denied");
  if (b.action === "stock") {
    const [s] = await q(
      "insert into stock(restaurant_id,name,station,unit,balance,threshold) values($1,$2,$3,$4,$5,$6) returning id",
      [
        r,
        z.string().trim().min(1).max(90).parse(b.name),
        station.parse(b.station),
        z.enum(["portion", "bottle", "piece", "g", "ml"]).parse(b.unit),
        quantity.parse(b.balance),
        quantity.parse(b.threshold),
      ],
    );
    await q(
      "insert into stock_moves(restaurant_id,stock_id,actor,kind,delta,balance) values($1,$2,$3,'Opening',$4,$4)",
      [r, s.id, actor, quantity.parse(b.balance)],
    );
    return;
  }
  const stock = id.parse(b.id);
  if (b.action === "recipe") {
    const item = id.parse(b.item);
    const [dish] = await q(
      "select station from menu_items where id=$1 for update",
      [item],
    );
    const [s] = await q("select station from stock where id=$1", [stock]);
    requireStock(
      dish && s && s.station === dish.station,
      "Choose a menu item from this station.",
    );
    if (b.remove === true) {
      await q("delete from recipes where stock_id=$1 and item=$2", [
        stock,
        item,
      ]);
      return;
    }
    const amount = quantity.max(1000000).parse(b.amount);
    const options = z.record(id, quantity.max(1000000)).parse(b.options ?? {});
    const valid = await q(
      "select id,true as variant from menu_item_variants where item=$1 union all select id,false from add_ons where item=$1",
      [item],
    );
    for (const [key, n] of Object.entries(options)) {
      const option = valid.find((v) => v.id === key);
      requireStock(
        option && (!option.variant || n >= amount),
        "Use a valid option. Variants must use at least the regular amount.",
      );
    }
    requireStock(
      amount || Object.values(options).some((n) => n > 0),
      "Enter a quantity for the item or an option.",
    );
    await q(
      "insert into recipes(restaurant_id,stock_id,item,amount,options) values($1,$2,$3,$4,$5::text::jsonb) on conflict(restaurant_id,item,stock_id) do update set amount=excluded.amount,options=excluded.options",
      [r, stock, item, amount, JSON.stringify(options)],
    );
    return;
  }
  const [s] = await q("select * from stock where id=$1 for update", [stock]);
  requireStock(s);
  if (!manager && s.station !== role) throw new HttpError(403, "Access denied");
  if (b.action === "threshold") {
    await q("update stock set threshold=$2 where id=$1", [
      stock,
      quantity.parse(b.threshold),
    ]);
    return;
  }
  const kind = z.enum(["Delivery", "Waste", "Count"]).parse(b.kind);
  if (kind === "Count" && !manager) throw new HttpError(403, "Access denied");
  const retry = id.parse(b.retry);
  const [prior] = await q("select stock_id from stock_moves where retry=$1", [
    retry,
  ]);
  if (prior) {
    requireStock(prior.stock_id === stock);
    return;
  }
  const n = quantity.parse(b.quantity);
  requireStock(kind === "Count" || n > 0, "Enter a positive quantity.");
  if (kind === "Count")
    requireStock(
      s.balance === b.expected,
      "Stock changed. Check the current count and try again.",
    );
  const balance =
    kind === "Count" ? n : s.balance + (kind === "Waste" ? -n : n);
  requireStock(
    balance >= 0 && balance <= 1000000000,
    "Adjustment exceeds stock limits.",
  );
  await q("update stock set balance=$2 where id=$1", [stock, balance]);
  await q(
    "insert into stock_moves(restaurant_id,stock_id,actor,kind,delta,balance,note,retry) values($1,$2,$3,$4,$5,$6,$7,$8)",
    [
      r,
      stock,
      actor,
      kind,
      balance - s.balance,
      balance,
      z
        .string()
        .trim()
        .max(180)
        .parse(b.note ?? ""),
      retry,
    ],
  );
}
// Aggregate shared ingredients across the entire basket. Always acquire locks in stock ID order.
export async function consume(
  q: Query,
  r: string,
  order: string,
  lines: Row[],
) {
  const recipes = await q(
    "select * from recipes where item=any($1::uuid[]) order by stock_id",
    ["{" + lines.map((l) => l.item).join(",") + "}"],
  );
  const totals = new Map<string, number>();
  for (const recipe of recipes) {
    for (const l of lines) {
      if (l.item !== recipe.item) continue;
      let used = recipe.options[l.variant] ?? recipe.amount;
      for (const extra of l.extras) used += recipe.options[extra] ?? 0;
      if (used)
        totals.set(
          recipe.stock_id,
          (totals.get(recipe.stock_id) ?? 0) + used * l.qty,
        );
    }
  }
  for (const [stock, used] of totals) {
    requireStock(
      used <= 1000000000,
      "Insufficient stock. Reduce the quantity and retry.",
    );
    const [s] = await q(
      `with deducted as (
         update stock set balance=balance-$2 where id=$1 and balance >= $2
         returning id,balance
       )
       insert into stock_moves(restaurant_id,stock_id,order_id,kind,delta,balance)
       select $3,id,$4,'Order',-$2::int,balance from deducted returning balance`,
      [stock, used, r, order],
    );
    requireStock(
      s,
      "Insufficient stock. Check your cart and reduce the quantity.",
    );
  }
  return totals.size > 0;
}
