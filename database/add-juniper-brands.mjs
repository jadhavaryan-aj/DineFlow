import { addBrands, brands } from "./juniper-brands.mjs";
import { readFile, writeFile, rename } from "node:fs/promises";
import assert from "node:assert/strict";
import { join } from "node:path";
import postgres from "postgres";
const root = join(process.env.HOME, "Library/Application Support/DineFlow");
assert.equal(process.env.PGHOST, root);
const path = join(root, "Juniper Social.html");
const sheet = await readFile(path, "utf8");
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
      .unsafe("set local role dine_owner;set local search_path=dine,public")
      .simple();
    const restaurant =
      await q`select id from restaurants where id=${id} and name='Juniper Social' for update`;
    assert.equal(restaurant.length, 1);
    const added = await addBrands(q, id);
    const actual =
      await q`select name,station,price from menu_items where restaurant_id=${id}`;
    for (const [name, , price] of Object.values(brands).flat())
      assert.ok(
        actual.some(
          (i) => i.name === name && i.station === "bar" && i.price === price,
        ),
      );
    console.log({
      added,
      items: actual.length,
      bar: actual.filter((i) => i.station === "bar").length,
    });
  });
  const updated = sheet.replace(
    "20 dishes · 16 cocktails · 4 non-alcoholic drinks · 12 tables",
    "20 dishes · 16 cocktails · 4 non-alcoholic drinks · 20 branded drinks · 12 tables",
  );
  if (updated !== sheet) {
    await writeFile(path + ".brands", updated, { mode: 0o600, flag: "wx" });
    await rename(path + ".brands", path);
  }
} catch (e) {
  console.error("Menu update failed", e.code || e.name, e.constraint || "");
  process.exitCode = 1;
} finally {
  await db.end();
}
