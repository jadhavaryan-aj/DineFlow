import { brands, bottle } from "./juniper-brands.mjs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";
import postgres from "postgres";
const root = join(process.env.HOME, "Library/Application Support/DineFlow");
assert.equal(process.env.PGHOST, root);
const sheet = await readFile(join(root, "Juniper Social.html"), "utf8");
const { id } = JSON.parse(
  sheet.match(/<script type="application\/json" id="demo">(.+?)<\/script>/)[1],
);
const photos = [];
for (const [name] of Object.values(brands).flat())
  photos.push({ name, bytes: await bottle(name) });
assert.equal(photos.length, 20);
const db = postgres({
  host: root,
  port: 55432,
  database: "dineflow",
  user: process.env.USER,
  max: 1,
});
try {
  const count = await db.begin(async (q) => {
    await q
      .unsafe("set local role dine_owner;set local search_path=dine,public")
      .simple();
    const [restaurant] =
      await q`select name from restaurants where id=${id} for update`;
    assert.equal(restaurant.name, "Juniper Social");
    let changed = 0;
    for (const { name, bytes } of photos) {
      const items =
        await q`select id,image from menu_items where restaurant_id=${id} and name=${name} and station='bar' for update`;
      assert.equal(items.length, 1);
      const [item] = items;
      if (item.image.endsWith("?fit=contain")) continue;
      const [photo] =
        await q`insert into photos(restaurant_id,content) values(${id},${bytes}) returning id`;
      await q`update menu_items set image=${"/photos/" + photo.id + "?fit=contain"} where restaurant_id=${id} and id=${item.id}`;
      changed++;
    }
    return changed;
  });
  console.log("Juniper Social bottle photographs updated", count);
} finally {
  await db.end();
}
