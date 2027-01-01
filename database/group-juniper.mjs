import { readFile } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";
import postgres from "postgres";
import { food } from "./juniper-menu.mjs";
import { orderCategories } from "./juniper-categories.mjs";
const root = join(process.env.HOME, "Library/Application Support/DineFlow");
assert.equal(process.env.PGHOST, root);
const sheet = await readFile(join(root, "Juniper Social.html"), "utf8");
const { id } = JSON.parse(
  sheet.match(/<script type="application\/json" id="demo">(.+?)<\/script>/)[1],
);
const db = postgres({
  host: root,
  port: 55432,
  database: "dineflow",
  user: process.env.USER,
  max: 1,
});
try {
  await db.begin(async (q) => {
    await q
      .unsafe(
        "set local role dine_owner;set local search_path=dine,public;set local lock_timeout='5s'",
      )
      .simple();
    await q.unsafe(
      await readFile("database/migrations/006_menu_order.sql", "utf8"),
    );
    const [r] = await q`select name from restaurants where id=${id} for update`;
    assert.equal(r.name, "Juniper Social");
    const rename = {
      "Bar bites": "Starters",
      "From the grill": "Tandoor & Grills",
      "Coastal plates": "Seafood",
      "Indian mains": "Main Course",
      "Rice & pasta": "Pasta",
    };
    for (const [old, name] of Object.entries(rename))
      await q`update menu_categories set name=${name} where restaurant_id=${id} and name=${old}`;
    await q`insert into menu_categories(restaurant_id,name) values(${id},'Rice & Biryani') on conflict do nothing`;
    for (const [name, rows] of Object.entries(food)) {
      const [category] =
        await q`select id from menu_categories where restaurant_id=${id} and name=${name}`;
      for (const [, dish] of rows) {
        const moved =
          await q`update menu_items set category=${category.id} where restaurant_id=${id} and name=${dish} and station='kitchen' returning id`;
        assert.equal(moved.length, 1);
      }
    }
    await orderCategories(q, id);
  });
  console.log("Juniper Social food categories updated");
} finally {
  await db.end();
}
