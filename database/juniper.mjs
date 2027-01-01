import { orderCategories } from "./juniper-categories.mjs";
import { addBrands } from "./juniper-brands.mjs";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { readFile, writeFile, access } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";
import postgres from "postgres";
import { food, drinks } from "./juniper-menu.mjs";
const root = join(process.env.HOME, "Library/Application Support/DineFlow");
assert.equal(process.env.PGHOST, root);
const file = join(root, "Juniper Social.html");
const url = "http://127.0.0.1:3100";
const name = "Juniper Social";
const db = postgres({
  host: root,
  port: 55432,
  database: "dineflow",
  user: process.env.USER,
  max: 1,
});
const logins = [
  "owner",
  "kitchen1",
  "kitchen2",
  "bar",
  "waiter1",
  "waiter2",
  "waiter3",
].map((login) => ({
  role: login.replace(/[0-9]/g, ""),
  email: login + "@juniper.test",
  password: randomBytes(15).toString("base64url"),
}));
const tables = Array.from({ length: 12 }, (_, i) => ({
  label: String(i + 1).padStart(2, "0"),
  token: randomUUID(),
}));
const images = JSON.parse(await readFile(".local-db/photo-map.json", "utf8"));
const categories = { ...food, ...drinks };
assert.equal(Object.values(food).flat().length, 20);
assert.equal(Object.values(drinks).flat().length, 20);
const id = randomUUID();
try {
  await db.begin(async (q) => {
    await q
      .unsafe("set local role dine_owner;set local search_path=dine,public")
      .simple();
    const existing = await q`select id from restaurants where name=${name}`;
    assert.equal(existing.length, 0, "Restaurant already exists");
    await q`insert into restaurants(id,name,state) values(${id},${name},'active')`;
    await q`insert into subscriptions(restaurant_id,plan,paid,expires) values(${id},'Growth',false,now()+interval '1 year')`;
    for (const member of logins) {
      const uid = randomUUID(),
        salt = randomBytes(24).toString("hex");
      const digest = scryptSync(member.password, salt, 64, {
        N: 32768,
        r: 8,
        p: 3,
        maxmem: 67108864,
      }).toString("hex");
      await q`insert into profiles(id,email,admin) values(${uid},${member.email},false)`;
      await q`insert into accounts(user_id,salt,digest,cost_version,verified_at) values(${uid},${salt},${digest},2,now())`;
      await q`insert into restaurant_members(restaurant_id,user_id,role) values(${id},${uid},${member.role})`;
    }
    for (const t of tables)
      await q`insert into restaurant_tables(restaurant_id,label,token) values(${id},${t.label},${t.token})`;
    for (const [group, rows] of Object.entries(categories)) {
      const category = randomUUID();
      await q`insert into menu_categories(id,restaurant_id,name) values(${category},${id},${group})`;
      for (const [
        photo,
        title,
        description,
        price,
        veg = true,
        addon,
      ] of rows) {
        const item = randomUUID();
        let image = "/" + photo + ".jpg";
        if (typeof photo === "number") {
          assert.ok(images[photo]?.url);
          const bytes = await readFile(".local-db/" + photo + ".webp");
          const [row] =
            await q`insert into photos(restaurant_id,content) values(${id},${bytes}) returning id`;
          image = "/photos/" + row.id;
        } else await access("public" + image);
        await q`insert into menu_items(id,restaurant_id,category,name,description,image,price,veg,station,created_at) values(${item},${id},${category},${title},${description},${image},${price},${veg},${group in drinks ? "bar" : "kitchen"},clock_timestamp())`;
        if (addon)
          await q`insert into add_ons(restaurant_id,item,name,price) values(${id},${item},${addon[0]},${addon[1]})`;
        const variant = {
          2: ["Full chicken", 300],
          11: ["Family portion", 390],
          13: ["Large", 99],
          16: ["Less sweet", 0],
          17: ["Chilli salt rim", 0],
          34: ["Less sugar", 0],
          latte: ["Large", 50],
        }[photo];
        if (variant)
          await q`insert into menu_item_variants(restaurant_id,item,name,price) values(${id},${item},${variant[0]},${variant[1]})`;
      }
    }
    await addBrands(q, id);
    await orderCategories(q, id);
    const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>Juniper Social • Test restaurant</title><style>
 body{max-width:850px;margin:auto;padding:5vw;background:#f8f5ed;color:#143a30;font:16px/1.55 system-ui}h1,h2{font:normal 46px Georgia;margin:16px 0}h2{font-size:29px;margin-top:38px}small{letter-spacing:2px;font-weight:bold}a{color:#14624b}nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:10px}nav a,.signin{background:#174b3f;color:white;text-decoration:none;padding:12px 18px;border-radius:10px;text-align:center}details{padding:14px 0;border-bottom:1px solid #d6d8c9}summary{cursor:pointer}code{font-size:16px;background:#fff;padding:4px;user-select:all}b{display:inline-block;min-width:105px;text-transform:capitalize}footer{margin:36px 0;color:#566c62;font-size:14px}</style>
 <small>DINEFLOW &nbsp; / &nbsp; PRIVATE DEMO</small><h1>Juniper Social</h1><p>20 dishes · 16 cocktails · 4 non-alcoholic drinks · 20 branded drinks · 12 tables</p>
 <h2>Guest menus</h2><nav>${tables.map((t) => `<a href="${url}/menu?table=${t.token}" target="_blank" rel="noopener">Table ${t.label}</a>`).join("")}</nav>
 <h2>Team logins</h2><p>Expand a row to reveal the password. Use separate browser profiles for simultaneous roles, or run the Juniper launcher.</p>
 ${logins.map((m) => `<details><summary><b>${m.email.split("@")[0]}</b> ${m.email}</summary><p>Password &nbsp; <code>${m.password}</code></p></details>`).join("")}
 <p style="margin-top:32px"><a class="signin" href="${url}/login" target="_blank" rel="noopener">Sign in to DineFlow</a></p>
 <h2>Try a full order</h2><p>At Table 01 add Chicken Lollipop, Schezwan dip and a Mojito for ₹813. Place the order and call a waiter. In Kitchen, accept the ticket, start preparing and mark it ready. In Service, respond to the call, mark the meal served and confirm the receipt. Check the owner's reports.</p>
 <footer>Private local logins. Keep this file on this Mac. No real email or money moves. Table links are the initial QR links and will expire if you rotate them.</footer>
 <script type="application/json" id="demo">${JSON.stringify({ id, logins, tables })}</script></html>`;
    await writeFile(file, html, { flag: "wx", mode: 0o600 });
  });
  console.log("Created Juniper Social with 60 items, 12 tables and 7 logins");
} catch (e) {
  console.error("Demo setup failed", e.code || e.name, e.constraint || "");
  process.exitCode = 1;
} finally {
  await db.end();
}
