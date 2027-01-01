import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { run } from "../lib/service";
import type { Row } from "../lib/db";
const owner = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "demo@example.test",
};
const staff = (action: string, b: Row = {}) =>
  run({ action, ...b }, owner, "test") as Promise<Row>;
const guest = (action: string, b: Row = {}) =>
  run(
    { action, ...b, token: "33333333-3333-4333-8333-333333333333" },
    null,
    "test",
  ) as Promise<Row>;
test("shared ingredient, add-on, count correction, waste and manual sold-out", async () => {
  const {
    stock: [s],
    items,
    extras: [extra],
  } = await staff("stock", {
    name: "Flour",
    station: "kitchen",
    balance: 350,
    unit: "g",
    threshold: 80,
  });
  const a = items.find((x: Row) => x.id === extra.item),
    b = items.find((x: Row) => x.name === "Punjabi Samosa");
  await staff("recipe", {
    id: s.id,
    item: a.id,
    amount: 100,
    options: { [extra.id]: 50 },
  });
  await staff("recipe", { id: s.id, item: b.id, amount: 50 });
  const { session, menuVersion } = await guest("open");
  const basket = {
    session,
    notes: "",
    method: "counter",
    retry: randomUUID(),
    lines: [
      { item: a.id, extras: [extra.id], qty: 2 },
      { item: b.id, extras: [], qty: 2 },
    ],
  };
  await assert.rejects(guest("order", basket), /Insufficient stock/);
  assert.equal((await staff("read")).stock[0].balance, 350);
  basket.lines[1].qty = 1;
  await guest("order", basket);
  const after = await guest("read", { session, menuVersion });
  assert.ok(!after.items.some((x: Row) => [a.id, b.id].includes(x.id)));
  const state = await staff("read");
  assert.equal(state.stock[0].balance, 0);
  assert.equal(state.moves.filter((m: Row) => m.kind === "Order").length, 1);
  await staff("toggle", { id: a.id });
  const adjust = (kind: string, quantity: number, expected?: number) =>
    staff("adjust", {
      id: s.id,
      kind,
      quantity,
      expected,
      retry: randomUUID(),
    });
  await assert.rejects(adjust("Waste", 1), /limits/);
  await assert.rejects(adjust("Count", 200, 350), /changed/);
  await adjust("Count", 200, 0);
  await adjust("Waste", 75);
  const restocked = await guest("read", { session });
  assert.ok(restocked.items.some((x: Row) => x.id === b.id));
  assert.ok(!restocked.items.some((x: Row) => x.id === a.id));
  await staff("toggle", { id: a.id });
  const menu = await guest("read", { session });
  assert.ok(menu.items.some((x: Row) => x.id === a.id));
  assert.ok(!menu.extras.some((x: Row) => x.id === extra.id));
  assert.equal((await staff("read")).stock[0].balance, 125);
});
