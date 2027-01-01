import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(4000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const tables = Array.from({ length: 8 }, (_, i) => ({
    id: "table" + i,
    token: "sample" + i,
    label: String(i + 1).padStart(2, "0"),
    available: i !== 7,
  }));
  const orders = ["Ready", "Preparing", "Served", "Ready"].map((status, i) => ({
    id: crypto.randomUUID(),
    label: ["02", "04", "05", "07"][i],
    created_at: new Date(Date.now() - (i + 5) * 60000).toISOString(),
    total: 418,
    method: i === 2 ? "upi" : "counter",
    status,
    lines: [
      { id: "a", name: "Butter Chicken", qty: 1, price: 349 },
      { id: "b", name: "Masala Chai", qty: 1, price: 69 },
    ],
  }));
  let calls = [
    {
      id: "call1",
      label: "04",
      kind: "Assistance",
      created_at: new Date(Date.now() - 90000).toISOString(),
    },
    {
      id: "call2",
      label: "05",
      kind: "Bill",
      created_at: new Date().toISOString(),
    },
  ];
  await p.route("**/api", async (route) => {
    const { action, id } = route.request().postDataJSON();
    switch (action) {
      case "read":
        break;
      case "advance":
        orders.find((x) => x.id === id).status = "Served";
        break;
      case "pay":
        orders.find((x) => x.id === id).paid = true;
        break;
      case "done":
        calls = calls.filter((x) => x.id !== id);
        break;
      case "availability": {
        const t = tables.find((x) => x.id === id);
        t.available = !t.available;
        break;
      }
      default:
        throw Error(action);
    }
    await route.fulfill({
      json: {
        role: "waiter",
        orders,
        calls,
        tables,
        restaurant: { name: "Masala House" },
        memberships: [],
      },
    });
  });
  const snap = async (n) => {
    await p.waitForTimeout(200);
    await p.screenshot({ path: "/tmp/waiter-" + n + ".png" });
  };
  const fits = async () =>
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  const click = async (text) =>
    p.getByText(text, { exact: true }).first().click();
  const tab = async (name) =>
    p.locator(".floorNav button").filter({ hasText: name }).click();
  await p.goto(
    (process.env.DF_PRODUCT
      ? "http://127.0.0.1:31287"
      : "http://127.0.0.1:3000") + "/dashboard?view=service",
  );
  await p.waitForSelector(".tableMap");
  await snap("mobile");
  for (const width of [320, 360, 768, 820, 1024, 1440]) {
    await p.setViewportSize({ width, height: 940 });
    await fits();
    if (width === 1440) await snap("desktop");
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.click(".floorTools button");
  await click("New order");
  assert.equal(await p.locator(".tableLink").count(), 7);
  await p.keyboard.press("Escape");
  await p.fill('[aria-label="Search service"]', "02");
  assert.equal(await p.locator(".tableTile").count(), 1);
  await click("Table 02");
  await snap("ticket");
  await click("Mark served");
  await p.getByText("Mark served").waitFor({ state: "detached" });
  await click("Review payment");
  await snap("payment");
  await click("Cancel");
  assert(!orders[0].paid);
  await click("Review payment");
  await click("Confirm receipt of ₹418");
  await p.waitForSelector(".floorDrawer[aria-label='Table 02'] .cancelFloor");
  await p.keyboard.press("Escape");
  await tab("Requests");
  await click("Done");
  await p.waitForFunction(
    () => document.querySelectorAll(".finishCall").length === 1,
  );
  await tab("Orders");
  await click("Ready");
  assert.equal(await p.locator(".serviceTicket").count(), 1);
  await tab("Payments");
  await fits();
  await tab("Floor");
  await click("Table 01");
  await click("Close table");
  await click("Close table");
  await p.waitForSelector(".floorDrawer", { state: "detached" });
  assert(!tables[0].available);
  await p.click('[aria-label="Switch theme"]');
  await snap("night");
  assert.deepEqual(errors, []);
  console.log("Service checks passed");
} finally {
  await browser.close();
}
