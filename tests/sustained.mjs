// Run only via DF_SUSTAINED=1 DF_GUESTS=1000 bash tests/capacity.sh
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "playwright-core";
import { writeFile } from "node:fs/promises";
const root = "http://127.0.0.1:31287";
export async function sustainedTest({ db, call, r, tables, guests, lines }) {
  assert.match(
    (await db`select current_database() as name`)[0].name,
    /^df_capacity_\d+$/,
  );
  const stats = {},
    errors = {},
    snapshots = [],
    pages = {},
    pending = new Set(),
    seen = new Set();
  let bytes = 0,
    peak = 0,
    inflight = 0;
  function fail(key) {
    errors[key] = (errors[key] || 0) + 1;
    if (errors[key] === 1) console.log("Failure", key);
  }
  function record(key, ms) {
    (stats[key] ??= []).push(Math.round(ms));
  }
  function summary() {
    return Object.fromEntries(
      Object.entries(stats).map(([k, v]) => {
        const sorted = [...v].sort((a, b) => a - b);
        return [
          k,
          {
            count: v.length,
            p50: sorted[Math.ceil(v.length * 0.5) - 1],
            p95: sorted[Math.ceil(v.length * 0.95) - 1],
            max: sorted.at(-1),
          },
        ];
      }),
    );
  }
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  async function page(role, width) {
    const p = await browser.newPage({
      baseURL: root,
      viewport: { width, height: 850 },
    });
    pages[role] = p;
    p.setDefaultTimeout(15000);
    p.on("pageerror", (e) => fail(role + " " + e.name));
    p.on("requestfailed", (req) =>
      fail(
        role + " failed " + req.resourceType() + " " + req.failure()?.errorText,
      ),
    );
    p.on("requestfinished", (req) => {
      const task = (async () => {
        const res = await req.response();
        if (!res) return;
        const type = req.resourceType();
        if (res.status() >= 400) fail(role + " " + type + " " + res.status());
        const time = req.timing().responseEnd;
        if (type === "image") record("Chrome image", time);
        else if (req.url() === root + "/api") {
          const action = req.postDataJSON().action;
          record(role + " " + action, time);
          if (action === "read" && !role.startsWith("guest")) {
            const data = await res.json();
            if (data.role !== role || data.restaurant?.id !== r)
              fail(role + " identity");
            if (
              ["bar", "kitchen"].includes(role) &&
              data.orders.some(
                (o) => o.lines.length !== 1 || o.lines[0].station !== role,
              )
            )
              fail(role + " routing");
            peak = Math.max(peak, data.orders.length);
          }
        } else record("Chrome " + type, time);
      })().catch(() => fail(role + " response check"));
      pending.add(task);
      void task.finally(() => pending.delete(task));
    });
    return p;
  }
  async function staff(role) {
    const p = await page(role, role === "waiter" ? 390 : 1360);
    const id = randomUUID(),
      email = role + "@example.test",
      password = randomBytes(20).toString("hex"),
      salt = randomUUID();
    const digest = scryptSync(password, salt, 64, {
      N: 32768,
      p: 3,
      maxmem: 67108864,
    }).toString("hex");
    await db`insert into dine.profiles(id,email) values(${id},${email})`;
    await db`insert into dine.accounts(user_id,salt,digest,cost_version,verified_at) values(${id},${salt},${digest},2,now())`;
    await db`insert into dine.restaurant_members values(${r},${id},${role})`;
    await p.goto("/login");
    await p.fill("input[name=email]", email);
    await p.fill("input[name=password]", password);
    await p.getByRole("button", { name: "Sign in", exact: true }).click();
    await p.waitForURL("**/dashboard");
    await p.waitForSelector(
      {
        owner: "button.metric",
        waiter: ".tableMap",
        bar: ".prepControls",
        kitchen: ".prepControls",
      }[role],
    );
  }
  async function measure(label, work) {
    const start = performance.now();
    try {
      await work();
      record(label, performance.now() - start);
    } catch (e) {
      fail(
        label +
          " " +
          (e.cause?.code || e.name) +
          " " +
          e.message.split("\n")[0].slice(0, 90),
      );
    }
  }
  async function request(g, action, extra = {}) {
    const { status, data } = await call({ ...g, action, ...extra });
    if (status !== 200) throw Error("HTTP " + status);
    if (action === "open") {
      assert.equal(data.items.length, 60);
      assert.equal(data.categories.length, 16);
      assert.ok(data.session && !seen.has(data.session));
      seen.add(data.session);
      g.session = data.session;
      g.menuVersion = data.menuVersion;
    } else {
      assert.equal(data.session, g.session);
      if (action === "read") assert.equal(data.menuUnchanged, true);
      if (action === "order") assert.equal(data.orders.length, 1);
      if (
        data.orders.some(
          (o) => o.session_id !== g.session || o.lines.length !== 2,
        )
      )
        throw Error("wrong ticket");
    }
  }
  async function photo(path) {
    assert.match(path, /^\/(photos\/[0-9a-f-]+(\?fit=contain)?|[\w-]+\.jpg)$/);
    const res = await fetch(root + path, {
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok || !res.headers.get("content-type")?.startsWith("image/"))
      throw Error("image " + res.status);
    const size = (await res.arrayBuffer()).byteLength;
    assert.ok(size > 0);
    bytes += size;
  }
  try {
    await Promise.all(["owner", "bar", "kitchen", "waiter"].map(staff));
    console.log("Four dashboards loaded");
    const customers = await Promise.all(
      Array.from({ length: 4 }, async (_, i) => {
        const p = await page("guest" + i, 390);
        await p.goto("/menu?table=" + tables[i].token);
        await p.waitForSelector(".dishTile");
        return p;
      }),
    );
    const photos = (
      await db`select image from dine.menu_items where restaurant_id=${r} order by name`
    ).map((x) => x.image);
    const start = performance.now();
    const until = (ms) => wait(Math.max(0, start + ms - performance.now()));
    const sessions = guests.map(async (g, i) => {
      await measure("open", () => request(g, "open"));
      if (!g.session) return;
      await Promise.all([
        (async () => {
          for (let k = 0; k < 10; k++) {
            await until(3000 + k * 26000 + (i % 100) * 150);
            await measure("image", () => photo(photos[(i + k * 7) % 60]));
          }
        })(),
        (async () => {
          for (let k = 0; k < 50; k++) {
            await until(3500 + k * 6000 + (i % 100) * 55);
            const lag =
              performance.now() - (start + 3500 + k * 6000 + (i % 100) * 55);
            record("schedule delay", lag);
            inflight++;
            await measure("read", () => request(g, "read"));
            if (k === Math.floor(i / 20))
              await measure("order", () =>
                request(g, "order", {
                  retry: randomUUID(),
                  method: "counter",
                  notes: "",
                  lines,
                }),
              );
            if (k === 1 && i % 100 === 0)
              await measure("call", () =>
                request(g, "call", { kind: "Assistance" }),
              );
            inflight--;
          }
        })(),
      ]);
    });
    const browsing = customers.map(async (p, i) => {
      for (let k = 0; k < 25; k++) {
        await until(5000 + 12000 * k + 500 * i);
        const label = ["Food", "Drinks", "All"][(i + k) % 3];
        await measure("Chrome filter", async () => {
          await p
            .locator(".menuScope")
            .getByRole("button", { name: label, exact: true })
            .click();
          assert.equal(
            await p.locator(".dishTile").count(),
            { All: 60, Food: 20, Drinks: 40 }[label],
          );
          await p
            .locator(".dishTile")
            .nth(k % 20)
            .scrollIntoViewIfNeeded();
        });
      }
    });
    const service = ["bar", "kitchen", "waiter", "owner"].map(async (role) => {
      const p = pages[role];
      for (let k = 0; k < 10; k++) {
        await until(20000 + 28000 * k);
        await measure(role + " interaction", async () => {
          if (role === "owner") {
            await p.click('aside [title="Menu"]');
            await p.getByText("New dish").first().waitFor();
            await p.locator("aside [title]").first().click();
          } else if (role === "waiter") {
            await p
              .locator(".floorNav button")
              .filter({ hasText: "Requests" })
              .click();
            await p.getByText("Done", { exact: true }).first().click();
            await p
              .locator(".floorNav button")
              .filter({ hasText: "Floor" })
              .click();
          } else {
            for (const name of [
              "Accept",
              role === "bar" ? "Start mixing" : "Start preparing",
              "Mark ready",
            ]) {
              await p
                .locator(".prepTicket")
                .getByRole("button", { name, exact: true })
                .first()
                .click();
            }
          }
        });
      }
    });
    const monitor = (async () => {
      for (let k = 1; k <= 10; k++) {
        await until(k * 30000);
        const [s] =
          await db`select count(*)::int orders,count(*) filter(where kitchen_status='Ready')::int kitchen,count(*) filter(where bar_status='Ready')::int bar from dine.orders where restaurant_id=${r}`;
        const snapshot = {
          seconds: k * 30,
          ...s,
          reads: stats.read?.length,
          images: stats.image?.length,
          inflight,
          errors: { ...errors },
        };
        snapshots.push(snapshot);
        console.log(JSON.stringify(snapshot));
      }
    })();
    await Promise.all([...sessions, ...browsing, ...service, monitor]);
    await until(310000);
    await Promise.allSettled([...pending]);
    const [check] =
      await db`select count(*)::int orders,count(distinct session_id)::int guests,count(*) filter(where kitchen_status is not null and bar_status is not null)::int both,(select count(*)::int from dine.waiter_requests where restaurant_id=${r} and done) as resolved from dine.orders where restaurant_id=${r}`;
    const rendered = {};
    for (const role of ["bar", "kitchen"])
      rendered[role] = await pages[role].locator(".prepTicket").count();
    const report = {
      duration: Math.round((performance.now() - start) / 1000),
      bytes,
      peak,
      rendered,
      check,
      errors,
      stats: summary(),
      snapshots,
    };
    await writeFile(
      ".local-db/sustained.json",
      JSON.stringify(report, null, 2),
    );
    console.log(JSON.stringify({ ...report, snapshots: undefined }));
    assert.equal(Object.keys(errors).length, 0);
    assert.ok(
      report.stats["schedule delay"].max < 6000,
      "Load generator missed a polling interval",
    );
    assert.equal(check.orders, 1000);
    assert.equal(check.guests, 1000);
    for (const role of ["kitchen", "bar"]) {
      assert.equal(rendered[role], 1000);
      assert.equal(stats[role + " advance"].length, 30);
    }
    assert.equal(stats["Chrome filter"].length, 100);
    assert.equal(stats.order.length, 1000);
    assert.equal(check.both, 1000);
    assert.equal(check.resolved, 10);
    assert.equal(stats.read.length, 50000);
    assert.equal(stats.image.length, 10000);
  } finally {
    await browser.close();
  }
}
