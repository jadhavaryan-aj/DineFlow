import { randomUUID, randomBytes, scryptSync } from "node:crypto";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
export async function inventoryTest(db, root, call) {
  assert.equal(root, "http://127.0.0.1:31287");
  assert.match(
    (await db`select current_database() as name`)[0].name,
    /^df_capacity_\d+$/,
  );
  const r = "22222222-2222-4222-8222-222222222222",
    token = "33333333-3333-4333-8333-333333333333";
  const [bar] =
    await db`update dine.menu_items set station='bar' where name='Masala Chai' returning id`;
  const [variant] =
    await db`insert into dine.menu_item_variants(restaurant_id,item,name,price) values(${r},${bar.id},'60 ml pour',99) returning id`;
  const [food] =
    await db`select id from dine.menu_items where name='Punjabi Samosa'`;
  const create = async (role) => {
    const id = randomUUID(),
      email = role + "@example.test",
      password = randomBytes(20).toString("hex"),
      salt = randomUUID(),
      digest = scryptSync(password, salt, 64, {
        N: 32768,
        p: 3,
        maxmem: 67108864,
      }).toString("hex");
    await db`insert into dine.profiles(id,email) values(${id},${email})`;
    await db`insert into dine.accounts(user_id,salt,digest,cost_version,verified_at) values(${id},${salt},${digest},2,now())`;
    await db`insert into dine.restaurant_members values(${r},${id},${role})`;
    const login = await call({ action: "login", email, password });
    assert.ok(login.cookie);
    return {
      email,
      password,
      request: (action, data = {}) => call({ action, ...data }, login.cookie),
    };
  };
  const owner = await create("owner"),
    bartender = await create("bar"),
    waiter = await create("waiter");
  async function ok(action, data) {
    const res = await owner.request(action, data);
    assert.equal(res.status, 200, JSON.stringify(res.data.error));
    return res.data;
  }
  const [s] = (
    await ok("stock", {
      name: "Test pours",
      unit: "ml",
      balance: 90,
      threshold: 30,
      station: "bar",
    })
  ).stock;
  await ok("recipe", {
    id: s.id,
    item: bar.id,
    amount: 30,
    options: { [variant.id]: 60 },
  });
  const k = (
    await ok("stock", {
      name: "Samosas",
      unit: "piece",
      balance: 1,
      threshold: 1,
      station: "kitchen",
    })
  ).stock.find((x) => x.name === "Samosas");
  await ok("recipe", { id: k.id, item: food.id, amount: 1 });
  const adjust = {
    id: k.id,
    quantity: 2,
    kind: "Delivery",
    retry: randomUUID(),
  };
  assert.equal((await bartender.request("adjust", adjust)).status, 403);
  assert.equal((await bartender.request("read")).data.stock.length, 1);
  assert.equal((await waiter.request("adjust", adjust)).status, 403);
  assert.equal((await waiter.request("read")).data.stock, undefined);
  const open = async () => {
    const result = await call({ action: "open", token });
    assert.equal(result.status, 200);
    assert.equal(result.data.stock, undefined);
    return result.data.session;
  };
  const sessions = await Promise.all(Array.from({ length: 20 }, open));
  const lines = [
    { item: food.id, qty: 1, extras: [] },
    { item: bar.id, qty: 1, extras: [], variant: variant.id },
  ];
  const order = (session) => ({
    action: "order",
    session,
    token,
    lines,
    retry: randomUUID(),
    notes: "",
    method: "counter",
  });
  const requests = sessions.map(order);
  const results = await Promise.all(requests.map((x) => call(x)));
  console.log(
    "Concurrent results",
    results.map((x) => x.status),
  );
  assert.equal(results.filter((x) => x.status === 200).length, 1);
  assert.equal(results.filter((x) => x.status === 409).length, 19);
  const winner = requests[results.findIndex((x) => x.status === 200)];
  const retried = await call(winner);
  assert.equal(retried.status, 200);
  assert.equal(retried.data.orders.length, 1);
  assert.ok(!retried.data.items.some((x) => x.id === food.id));
  assert.ok(!retried.data.variants.some((x) => x.id === variant.id));
  assert.ok(retried.data.items.some((x) => x.id === bar.id));
  const current = await ok("read");
  assert.equal(current.stock.find((x) => x.id === s.id).balance, 30);
  assert.equal(current.stock.find((x) => x.id === k.id).balance, 0);
  assert.equal(current.moves.filter((x) => x.kind === "Order").length, 2);
  await ok("adjust", adjust);
  await ok("adjust", adjust);
  assert.equal((await ok("read")).stock.find((x) => x.id === k.id).balance, 2);
  assert.ok(
    (
      await call({ action: "read", token, session: winner.session })
    ).data.items.some((x) => x.id === food.id),
  );
  const duplicate = order(sessions[0]);
  duplicate.lines = [{ item: food.id, qty: 1, extras: [] }];
  const copies = await Promise.all([call(duplicate), call(duplicate)]);
  assert.ok(copies.every((c) => c.status === 200));
  assert.equal((await ok("read")).stock.find((x) => x.id === k.id).balance, 1);
  console.log(
    "Last portion, mixed order rollback, retries, variant availability, restock and permissions passed",
  );
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const p = await browser.newPage({
      baseURL: root,
      viewport: { width: 1360, height: 880 },
    });
    p.setDefaultTimeout(8000);
    await p.goto("/login");
    await p.fill("input[name=email]", owner.email);
    await p.fill("input[name=password]", owner.password);
    await p.getByRole("button", { name: "Sign in", exact: true }).click();
    await p.click('aside [title="Inventory"]');
    await p.getByText("Samosas", { exact: true }).waitFor();
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    await click("Adjust");
    await p.fill("input[name=quantity]", "9");
    await click("Save changes");
    await p.getByText("10 piece", { exact: true }).waitFor();
    await click("Recipe");
    await p.waitForSelector("select[name=item]");
    await click("Save recipe");
    await p.waitForSelector("dialog", { state: "detached" });
    await click("History");
    await p.getByText("+9 piece", { exact: true }).waitFor();
    await click("On hand");
    await p.locator(".stockTabs button").last().click();
    await p.getByText("Test pours", { exact: true }).waitFor();
    for (const width of [1360, 390, 320]) {
      await p.setViewportSize({ width, height: 850 });
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "overflow at " + width,
      );
    }
    console.log("Inventory browser workflow and desktop/mobile widths passed");
  } finally {
    await browser.close();
  }
}
