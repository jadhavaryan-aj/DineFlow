import test from "node:test";
import assert from "node:assert/strict";
import { run } from "../lib/service";
import { transaction } from "../lib/db";
const owner = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "demo@example.test",
};
const token = "33333333-3333-4333-8333-333333333333";
test("guest through settlement", async () => {
  const guest = (action: string, data = {}) =>
    run({ action, token, ...data }, null, "test") as Promise<any>;
  const staff = (action: string, data = {}) =>
    run({ action, ...data }, owner, "test") as Promise<any>;
  const { session, items, extras } = await guest("open");
  const b = {
    session,
    retry: crypto.randomUUID(),
    notes: "",
    method: "counter",
    lines: [
      {
        item: items.find((i: any) => i.name === "Butter Chicken").id,
        qty: 2,
        price: 1,
        extras: [extras[0].id],
      },
    ],
  };
  await assert.rejects(guest("order", { ...b, session: crypto.randomUUID() }));
  await assert.rejects(guest("table", { session, label: "bad" }));
  const {
    orders: [o],
  } = await guest("order", b);
  assert.equal(o.total, 828);
  assert.equal((await guest("order", b)).orders.length, 1);
  await assert.rejects(guest("pay", { session, id: o.id }));
  await assert.rejects(staff("advance", { id: o.id, status: "Ready" }));
  for (const status of ["New", "Accepted", "Preparing", "Ready"])
    await staff("advance", { id: o.id, status });
  assert.equal((await guest("read", { session })).orders[0].status, "Served");
  assert.equal((await staff("pay", { id: o.id })).sales[0].revenue, 828);
  await assert.rejects(staff("pay", { id: o.id }));
});
test("RLS and membership isolation", async () => {
  const other = { id: crypto.randomUUID(), email: "other@example.test" };
  const { id } = (await run(
    { action: "create", name: "Second" },
    other,
    "test",
  )) as { id: string };
  await assert.rejects(
    run({ action: "table", restaurant: id, label: "bad" }, owner, "test"),
  );
  await assert.rejects(run({ action: "read", platform: true }, other, "test"));
  await transaction(async (q) => {
    await q("select set_config('app.tenant',$1,true)", [id]);
    await q("set local role dine_app");
    assert.equal((await q("select * from menu_items")).length, 0);
  });
});
test("role boundaries, approval, menu, QR rotation and suspension", async () => {
  const u = { id: crypto.randomUUID(), email: "staff@example.test" };
  const owner2 = { id: crypto.randomUUID(), email: "third@example.test" };
  const call = (action: string, b = {}, who = owner2) =>
    run({ action, ...b }, who, "workflow") as Promise<any>;
  const { id } = await call("create", { name: "Café" });
  await assert.rejects(call("table", { label: "01" }));
  await call("state", { platform: true, id, state: "active" }, owner);
  await call("read", {}, u);
  await call("invite", { email: u.email, role: "kitchen" });
  await assert.rejects(call("table", { label: "01" }, u));
  const {
    categories: [c],
  } = await call("category", { name: "Lunch" });
  const {
    items: [item],
  } = await call("item", {
    category: c.id,
    name: "Dal",
    price: 120,
    image: "",
    description: "",
    veg: true,
  });
  const {
    tables: [t],
  } = await call("table", { label: "01" });
  const guest = await call("open", { token: t.token });
  assert.equal(guest.items.length, 1);
  const poll = {
    token: t.token,
    session: guest.session,
    menuVersion: guest.menuVersion,
  };
  const cached = await call("read", poll);
  assert.equal(cached.menuUnchanged, true);
  assert.equal(cached.items, undefined);
  await call("toggle", { id: item.id });
  const changed = await call("read", poll);
  assert.notEqual(changed.menuVersion, guest.menuVersion);
  assert.equal(changed.items.length, 0);
  await assert.rejects(
    call("order", {
      token: t.token,
      session: guest.session,
      method: "counter",
      notes: "",
      retry: crypto.randomUUID(),
      lines: [{ item: item.id, qty: 1, extras: [] }],
    }),
  );
  const {
    tables: [fresh],
  } = await call("rotate", { id: t.id });
  await assert.rejects(call("open", { token: t.token }));
  await assert.rejects(
    call("read", { token: fresh.token, session: guest.session }),
  );
  await call("state", { platform: true, id, state: "suspended" }, owner);
  await assert.rejects(call("open", { token: fresh.token }));
});

test("platform analytics, manual subscription and stale retry", async () => {
  const platform = (action: string, extra = {}) =>
    run(
      { action, platform: true, ...extra },
      owner,
      "admin-test",
    ) as Promise<any>;
  const original = await platform("read");
  const r = original.restaurants.find((x: any) => x.name === "Masala House");
  assert.equal(r.owner, owner.email);
  assert.equal(
    original.activity.reduce((v: number, x: any) => v + x.orders, 0),
    original.restaurants.reduce((v: number, x: any) => v + x.usage_count, 0),
  );
  const args = {
    id: r.id,
    plan: "Growth",
    expectedExpiry: new Date(r.expires).toISOString(),
  };
  const next = await platform("plan", args);
  const paid = next.restaurants.find((x: any) => x.id === r.id);
  assert.equal(paid.paid, true);
  assert.equal(paid.price, 999);
  assert.ok(Date.parse(paid.expires) > Date.parse(r.expires));
  await assert.rejects(platform("plan", args), /Subscription changed/);
  const prices = await platform("price", { name: "Enterprise", price: null });
  assert.equal(
    prices.plans.find((x: any) => x.name === "Enterprise").price,
    null,
  );
});

test("bar-only drinks stay separate and can only be prepared by the assigned station", async () => {
  const call = (who: typeof owner, action: string, b = {}) =>
    run({ action, ...b }, who, "bar-test") as Promise<any>;
  const bar = { id: crypto.randomUUID(), email: "bar@test.example" };
  const cook = { id: crypto.randomUUID(), email: "chef@test.example" };
  for (const [who, role] of [
    [bar, "bar"],
    [cook, "kitchen"],
  ] as const) {
    await call(who, "read");
    await call(owner, "invite", { role, email: who.email });
  }
  const d = await call(owner, "read");
  const tea = d.items.find((i: any) => i.name === "Masala Chai");
  await call(owner, "item", { ...tea, station: "bar" });
  const { session } = (await run(
    { action: "open", token },
    null,
    "bar-guest",
  )) as any;
  const {
    orders: [order],
  } = (await run(
    {
      action: "order",
      session,
      token,
      retry: crypto.randomUUID(),
      notes: "",
      method: "counter",
      lines: [{ item: tea.id, qty: 1, extras: [] }],
    },
    null,
    "bar-guest",
  )) as any;
  assert.ok(
    !(await call(cook, "read")).orders.some((o: any) => o.id === order.id),
  );
  assert.equal(
    (await call(bar, "read")).orders[0].lines[0].name,
    "Masala Chai",
  );
  await assert.rejects(
    call(cook, "advance", { id: order.id, status: "New", station: "bar" }),
  );
  await assert.rejects(
    call(bar, "advance", { id: order.id, status: "New", station: "kitchen" }),
  );
  for (const status of ["New", "Accepted", "Preparing"])
    await call(bar, "advance", { id: order.id, status });
  await assert.rejects(call(bar, "advance", { id: order.id, status: "Ready" }));
  await call(owner, "advance", { id: order.id, status: "Ready" });
});
