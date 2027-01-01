import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  p.setDefaultTimeout(4500);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const orders = [
    ["New", "05", 28, ["Chicken Thali", "Masala Chai"]],
    [
      "New",
      "04",
      230,
      ["Butter Chicken + Garlic naan", "Paneer Tikka"],
      "Less spicy, extra chutney on the side.",
    ],
    ["Accepted", "08", 275, ["Punjabi Samosa", "Masala Chai"]],
    [
      "Preparing",
      "12",
      507,
      ["Paneer Tikka", "Garlic naan", "Butter Chicken"],
      "No onions in the gravy.",
    ],
    ["Ready", "02", 599, ["Masala Chai", "Chicken Thali"]],
    ["Served", "07", 980, ["Butter Chicken"]],
  ].map(([status, label, age, items, notes]) => ({
    status,
    label,
    notes,
    id: crypto.randomUUID(),
    created_at: new Date(Date.now() - age * 1000).toISOString(),
    lines: items.map((name, i) => ({ name, id: i, qty: i + 1 })),
  }));
  let role = "owner";
  await p.route("**/api", async (r) => {
    const input = r.request().postDataJSON();
    if (input.action === "advance") {
      const o = orders.find((x) => x.id === input.id);
      assert.equal(o.status, input.status);
      o.status = {
        New: "Accepted",
        Accepted: "Preparing",
        Preparing: "Ready",
        Ready: "Served",
      }[o.status];
    } else assert.equal(input.action, "read");
    await r.fulfill({
      json: {
        role,
        orders,
        restaurant: { name: "Masala House" },
        memberships: [],
        calls: [],
        sales: [],
        items: [],
        tables: [],
      },
    });
  });
  await p.goto(
    (process.env.DF_PRODUCT
      ? "http://127.0.0.1:31287"
      : "http://127.0.0.1:3000") + "/dashboard?view=kitchen",
  );
  await p.waitForSelector(".prepTicket");
  const snap = async (name) => {
    await p.waitForTimeout(200);
    await p.screenshot({ path: "/tmp/kds-" + name + ".png", fullPage: true });
  };
  const fits = async () =>
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  await snap("desktop");
  await p.click(".soundBtn");
  await p.click('[aria-label="Focus mode"]');
  assert.equal(await p.locator(".topline").isVisible(), false);
  await p.keyboard.press("Escape");
  await p.click('[aria-label="Switch theme"]');
  await p.click('[aria-label="Focus mode"]');
  await snap("dark");
  await p.keyboard.press("Escape");
  await p.click('[aria-label="Switch theme"]');
  await p.fill(".prepFind input", "naan");
  assert.equal(await p.locator(".prepTicket").count(), 2);
  await p.click(".newNotice");
  for (const width of [1280, 1100, 1024, 820, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 844 });
    await fits();
    if (width === 390) await snap("mobile");
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.locator(".prepFilters button").nth(1).click();
  assert.equal(await p.locator(".prepTicket").count(), 2);
  await p.locator(".prepFilters button").first().click();
  const ticket = p.locator(".prepTicket").filter({ hasText: "Table 04" });
  for (const text of [
    "Accept",
    "Start preparing",
    "Mark ready",
    "Mark served",
  ]) {
    await ticket.getByRole("button", { name: text }).click();
  }
  await ticket.waitFor({ state: "detached" });
  role = "kitchen";
  await p.reload();
  await p.waitForSelector(".awaitPickup");
  assert.equal(await p.locator(".pickup .advance").count(), 0);
  assert.deepEqual(errors, []);
  console.log("Kitchen checks passed");
} finally {
  await browser.close();
}
