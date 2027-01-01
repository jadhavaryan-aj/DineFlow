import { consume } from "./inventory";
import { z } from "zod";
import type { Query, Row } from "./db";
export function ensure(
  value: unknown,
  message = "Access denied",
): asserts value {
  if (!value) throw new Error(message);
}
const basket = z.object({
  retry: z.uuid().toLowerCase(),
  method: z.enum(["counter", "upi", "simulation", "razorpay_test", "razorpay"]),
  notes: z.string().max(400),
  lines: z
    .array(
      z.object({
        item: z.uuid().toLowerCase(),
        qty: z.number().int().min(1).max(50),
        variant: z.uuid().toLowerCase().optional(),
        extras: z.array(z.uuid().toLowerCase()).max(12),
      }),
    )
    .min(1)
    .max(40),
});
export async function place(q: Query, r: string, s: string, input: Row) {
  const b = basket.parse(input);
  await q("select id from table_sessions where id=$1 for update", [s]);
  const [prior] = await q(
    "select id from orders where retry=$1 and session_id=$2",
    [b.retry, s],
  );
  if (prior) return false;
  const lines = [];
  for (const line of b.lines) {
    const [item] = await q(
      "select name,price,station from menu_items where id=$1 and available for share",
      [line.item],
    );
    ensure(item, "Dish unavailable");
    const extras = await q(
      "select name,price from add_ons where item=$1 and id=any($2::uuid[]) union all select name,price from menu_item_variants where item=$1 and id=$3",
      [line.item, "{" + line.extras.join(",") + "}", line.variant ?? null],
    );
    ensure(
      extras.length === line.extras.length + Number(!!line.variant),
      "Invalid options",
    );
    lines.push({
      ...line,
      station: item.station,
      name: [item, ...extras].map((x) => x.name).join(" + "),
      price: extras.reduce((v, e) => v + e.price, item.price),
    });
  }
  const total = lines.reduce((v, l) => v + l.qty * l.price, 0);
  ensure(total <= 1000000, "Order exceeds limit");
  const [order] = await q(
    "insert into orders(restaurant_id,session_id,retry,method,notes,total,kitchen_status,bar_status) values($1,$2,$3,$4,$5,$6,$7,$8) returning id",
    [
      r,
      s,
      b.retry,
      b.method,
      b.notes,
      total,
      lines.some((l) => l.station === "kitchen") ? "New" : null,
      lines.some((l) => l.station === "bar") ? "New" : null,
    ],
  );
  for (const l of lines)
    await q(
      "insert into order_items(restaurant_id,order_id,item,name,qty,price,station) values($1,$2,$3,$4,$5,$6,$7)",
      [r, order.id, l.item, l.name, l.qty, l.price, l.station],
    );
  await q(
    "insert into order_status_history(restaurant_id,order_id,status) values($1,$2,'New')",
    [r, order.id],
  );
  return consume(q, r, order.id, lines);
}
export async function advance(
  q: Query,
  r: string,
  id: string,
  status: string,
  floor: boolean,
  role: string,
  station?: "bar" | "kitchen",
) {
  const stages = ["New", "Accepted", "Preparing", "Ready", "Served"];
  const index = stages.indexOf(status);
  ensure(index >= 0 && index < 4);
  const serving = status === "Ready";
  const manage = role === "owner" || role === "manager";
  ensure(serving ? floor : manage || role === "bar" || role === "kitchen");
  // Serialize changes to the same bill so simultaneous station updates cannot overwrite one another.
  const [order] = await q(
    "select status,kitchen_status,bar_status from orders where id=$1 for update",
    [id],
  );
  ensure(order, "Ticket changed. Refresh and retry.");
  const target =
    station ??
    (role === "bar" || role === "kitchen"
      ? role
      : order.bar_status && !order.kitchen_status
        ? "bar"
        : "kitchen");
  ensure(serving || manage || role === target);
  const states = { kitchen: order.kitchen_status, bar: order.bar_status };
  ensure(states[target] === status, "Ticket changed. Refresh and retry.");
  if (serving && !station && states.kitchen && states.bar) {
    ensure(order.status === "Ready", "Ticket changed. Refresh and retry.");
    states.kitchen = states.bar = "Served";
  } else states[target] = stages[index + 1];
  const active = Object.values(states)
    .filter(Boolean)
    .map((x) => stages.indexOf(x));
  const slow = Math.min(...active),
    fast = Math.max(...active);
  const overall =
    stages[
      slow === 0 && fast > 0
        ? Math.min(fast, 2)
        : slow === 1 && fast > 1
          ? 2
          : slow
    ];
  await q(
    "update orders set kitchen_status=$1,bar_status=$2,status=$3 where id=$4",
    [states.kitchen, states.bar, overall, id],
  );
  if (order.status !== overall)
    await q(
      "insert into order_status_history(restaurant_id,order_id,status) values($1,$2,$3)",
      [r, id, overall],
    );
}
