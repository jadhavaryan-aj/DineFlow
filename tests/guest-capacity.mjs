// DF_GUESTS=500 bash tests/capacity.sh (or 1000). Scratch database only.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { food, drinks } from "../database/juniper-menu.mjs";
import { readFile } from "node:fs/promises";
import { brands, bottle } from "../database/juniper-brands.mjs";
import { courses, beverages } from "../database/juniper-categories.mjs";

export async function testGuests(db, call, n) {
  assert.ok([500, 1000].includes(n));
  assert.match(
    (await db`select current_database() as name`)[0].name,
    /^df_capacity_\d+$/,
  );
  const sustained = process.env.DF_SUSTAINED === "1";
  if (sustained) {
    assert.equal(n, 1000);
  }
  const r = randomUUID(),
    names = [...courses, ...beverages],
    lines = [];
  await db.begin(async (q) => {
    await q`insert into dine.restaurants(id,name,state) values(${r},'Juniper Social','active')`;
    await q`insert into dine.subscriptions(restaurant_id) values(${r})`;
    await q`insert into dine.restaurant_tables(restaurant_id,label,token) select ${r},lpad(i::text,2,'0'),gen_random_uuid() from generate_series(1,12) i`;
    for (const [i, group] of names.entries()) {
      const c = randomUUID(),
        station = food[group] ? "kitchen" : "bar";
      await q`insert into dine.menu_categories(id,restaurant_id,name,display_order) values(${c},${r},${group},${i + 1})`;
      for (const row of food[group] ?? drinks[group] ?? brands[group]) {
        const [, name, desc, price, veg = true] = brands[group]
          ? [null, ...row.slice(0, 3)]
          : row;
        const item = randomUUID();
        let image = "/photos/" + randomUUID();
        if (sustained) {
          if (!brands[group] && typeof row[0] === "string")
            image = "/" + row[0] + ".jpg";
          else {
            const bytes = brands[group]
              ? await bottle(name)
              : await readFile(".local-db/" + row[0] + ".webp");
            const [photo] =
              await q`insert into dine.photos(restaurant_id,content) values(${r},${bytes}) returning id`;
            image =
              "/photos/" + photo.id + (brands[group] ? "?fit=contain" : "");
          }
        }
        await q`insert into dine.menu_items(id,restaurant_id,category,name,description,image,price,veg,station) values(${item},${r},${c},${name},${desc},${image},${price},${veg},${station})`;
        if (["Butter Chicken", "Kingfisher Premium"].includes(name))
          lines.push({ item, qty: 1, extras: [] });
      }
    }
  });
  assert.equal(lines.length, 2);
  if (process.env.DF_STOCK === "1") {
    for (const line of lines) {
      const [s] =
        await db`insert into dine.stock(restaurant_id,station,name,unit,balance,threshold) select restaurant_id,station,name,'portion',${n + 1},5 from dine.menu_items where id=${line.item} returning id`;
      await db`insert into dine.recipes(restaurant_id,stock_id,item,amount) values(${r},${s.id},${line.item},1)`;
    }
  }
  const tables =
    await db`select * from dine.restaurant_tables where restaurant_id=${r}`;
  const guests = Array.from({ length: n }, (_, i) => ({
    token: tables[i % 12].token,
  }));
  if (sustained) {
    const { sustainedTest } = await import("./sustained.mjs");
    return sustainedTest({ db, call, r, tables, guests, lines });
  }
  const versions = new Map();
  async function wave(label, make) {
    const start = performance.now(),
      counts = {},
      times = [];
    await Promise.all(
      guests.map(async (g, i) => {
        const t = performance.now();
        let key;
        try {
          const request = make(i);
          const { status, data } = await call({ ...g, ...request });
          key = status;
          if (status === 200) {
            if (
              !data.menuVersion ||
              (request.menuVersion
                ? !data.menuUnchanged ||
                  data.items !== undefined ||
                  data.menuVersion !== request.menuVersion
                : data.items?.length !== 60 ||
                  data.categories?.map((x) => x.name).join() !==
                    names.join()) ||
              (request.action === "order" &&
                (data.orders?.length !== 1 ||
                  data.orders[0].session_id !== g.session ||
                  data.orders[0].lines?.length !== 2)) ||
              !data.session ||
              (g.session && g.session !== data.session)
            )
              key = "invalid";
            else {
              g.session = data.session;
              versions.set(i, data.menuVersion);
              times.push(performance.now() - t);
            }
          }
        } catch (e) {
          key = e.cause?.code ?? e.name;
        }
        counts[key] = (counts[key] ?? 0) + 1;
      }),
    );
    times.sort((a, b) => a - b);
    const pct = (p) => Math.round(times[Math.ceil(times.length * p) - 1]);
    console.log(
      JSON.stringify({
        n,
        label,
        counts,
        p50: pct(0.5),
        p95: pct(0.95),
        max: pct(1),
        wallMs: Math.round(performance.now() - start),
      }),
    );
    assert.equal(counts[200], n, label);
  }
  if (new Date().getSeconds() > 53) await wait(7100);
  await wave("open", () => ({ action: "open" }));
  assert.equal(new Set(guests.map((g) => g.session)).size, n);
  // Observe a complete fixed minute, even if the initial QR burst straddles a boundary.
  const offset = Date.now() % 60000;
  if (offset > 3000) await wait(60000 - offset + 200);
  const start = performance.now();
  for (let i = 0; i < 10; i++) {
    await wait(Math.max(0, start + i * 6000 - performance.now()));
    await wave("read " + (i + 1), (j) => ({
      action: "read",
      menuVersion: process.env.DF_FULL_MENU ? undefined : versions.get(j),
    }));
  }
  await wave("mixed orders", () => ({
    action: "order",
    method: "counter",
    notes: "",
    retry: randomUUID(),
    lines,
  }));
  const [result] =
    await db`select count(*)::int orders,count(distinct session_id)::int guests,count(*) filter(where kitchen_status is not null and bar_status is not null)::int both from dine.orders where restaurant_id=${r}`;
  console.log(result);
  if (process.env.DF_STOCK === "1") {
    const stock =
      await db`select s.station,s.balance,count(m.id)::int as deductions from dine.stock s left join dine.stock_moves m on m.stock_id=s.id where s.restaurant_id=${r} group by s.id`;
    console.log(stock);
    assert.ok(
      stock.length === 2 &&
        stock.every((x) => x.balance === 1 && x.deductions === n),
    );
  }
  assert.deepEqual({ ...result }, { orders: n, guests: n, both: n });
}
