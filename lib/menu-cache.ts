import { createHash } from "node:crypto";
import type { Query, Row } from "./db";

// Only public menu data may be shared. Call after tenant and session checks.
type Entry = { expires: number; menu?: Row };
const menus = new Map<string, Entry>();
export function invalidateMenu(restaurant: string) {
  menus.delete(restaurant);
}

async function catalog(q: Query, manage: boolean) {
  const data = {
    items: await q(
      "select * from menu_items " +
        (manage ? "" : "where available") +
        " order by created_at,id",
    ),
    categories: await q(
      "select * from menu_categories order by display_order,created_at,name",
    ),
    variants: await q("select * from menu_item_variants order by id"),
    extras: await q("select * from add_ons order by id"),
  };
  if (!manage) {
    const limits = await q(
      "select item,amount,options,balance from recipes join stock on stock.id=stock_id where balance<amount or options <> '{}'::jsonb",
    );
    data.items = data.items.filter(
      (x) => !limits.some((l) => l.item === x.id && l.balance < l.amount),
    );
    data.variants = data.variants.filter(
      (v) =>
        !limits.some(
          (l) => l.item === v.item && l.balance < (l.options[v.id] ?? l.amount),
        ),
    );
    data.extras = data.extras.filter(
      (v) =>
        !limits.some(
          (l) =>
            l.item === v.item && l.balance < l.amount + (l.options[v.id] ?? 0),
        ),
    );
  }
  return data;
}

export async function menuFor(
  q: Query,
  restaurant: string,
  role: string,
  version: unknown,
  changed = false,
) {
  if (role !== "guest")
    return catalog(q, role === "owner" || role === "manager");
  // Never publish a catalog containing uncommitted stock changes.
  let entry: Entry | undefined = changed
    ? { expires: 0 }
    : menus.get(restaurant);
  if (!entry || (!changed && entry.expires <= Date.now())) {
    if (menus.size >= 128) menus.delete(menus.keys().next().value!);
    entry = { expires: Date.now() + 2000 };
    menus.set(restaurant, entry);
  }
  if (!entry.menu) {
    // A concurrent edit detaches this entry, so a slow read cannot repopulate it.
    const menu = await catalog(q, false);
    const menuVersion = createHash("sha256")
      .update(JSON.stringify(menu))
      .digest("hex");
    entry.menu = { ...menu, menuVersion };
  }
  return version === entry.menu.menuVersion
    ? { menuVersion: version, menuUnchanged: true }
    : entry.menu;
}
