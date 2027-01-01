import postgres from "postgres";
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { readFile, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";
const root = join(process.env.HOME, "Library/Application Support/DineFlow");
assert.equal(process.env.PGHOST, root);
const file = join(root, "Juniper Social.html");
const sheet = await readFile(file, "utf8");
const original = sheet.match(
  /<script type="application\/json" id="demo">(.+?)<\/script>/,
)[1];
const data = JSON.parse(original);
const id = data.id;
assert.ok(!data.logins.some((m) => m.role === "bar"));
const member = {
  email: "bar@juniper.test",
  role: "bar",
  password: randomBytes(15).toString("base64url"),
};
const uid = randomUUID(),
  salt = randomBytes(24).toString("hex");
const digest = scryptSync(member.password, salt, 64, {
  N: 32768,
  r: 8,
  p: 3,
  maxmem: 67108864,
}).toString("hex");
data.logins.push(member);
const updated = sheet
  .replace(original, JSON.stringify(data))
  .replace(
    '<p style="margin-top:32px">',
    `<details><summary><b>Bar</b> ${member.email}</summary><p>Password &nbsp; <code>${member.password}</code></p></details><p style="margin-top:32px">`,
  )
  .replace(
    "In Kitchen,",
    "In Bar, accept the Mojito, start mixing and mark it ready. In Kitchen,",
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
      .unsafe("set local role dine_owner;set local lock_timeout='5s'")
      .simple();
    await q
      .unsafe(await readFile("database/migrations/005_bar.sql", "utf8"))
      .simple();
    const rows =
      await q`update menu_items i set station='bar' from menu_categories c where i.category=c.id and i.restaurant_id=${id} and c.name in ('House cocktails','Classic cocktails','Long drinks','Zero proof') returning i.id`;
    assert.equal(rows.length, 20);
    await q`update order_items l set station=i.station from menu_items i where l.restaurant_id=${id} and l.item=i.id`;
    await q`update orders o set bar_status=status,kitchen_status=case when exists(select 1 from order_items l where l.order_id=o.id and l.station='kitchen') then status else null end where o.restaurant_id=${id} and exists(select 1 from order_items l where l.order_id=o.id and l.station='bar')`;
    await q`insert into profiles(id,email,admin) values(${uid},${member.email},false)`;
    await q`insert into accounts(user_id,salt,digest,cost_version,verified_at) values(${uid},${salt},${digest},2,now())`;
    await q`insert into restaurant_members(restaurant_id,user_id,role) values(${id},${uid},'bar')`;
    await writeFile(file + ".next", updated, { flag: "wx", mode: 0o600 });
  });
  await rename(file + ".next", file);
  console.log("Juniper Social bar enabled, 20 drinks assigned");
} catch (e) {
  console.error("Bar migration failed", e.code || e.name, e.constraint || "");
  process.exitCode = 1;
} finally {
  await db.end();
}
