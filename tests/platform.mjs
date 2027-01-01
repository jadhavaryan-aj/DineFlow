import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 1070 } });
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const names = [
    "Cinnamon House",
    "The Chai Room",
    "Olive & Oak",
    "Saffron Kitchen",
    "Bay Leaf Café",
    "The Tandoor",
    "Cardamom",
    "Copper Pot",
    "Garden Bistro",
    "The Curry Club",
    "Lake House",
    "Peach Café",
    "Mint Kitchen",
    "Banyan House",
    "Chilli & Lime",
    "Plum Corner",
  ];
  const plans = ["Starter", "Growth", "Premium", "Enterprise"].map(
    (name, i) => ({ name, price: [599, 999, 1999, null][i] }),
  );
  const asOf = "2026-12-31T10:00:00.000Z";
  const day = (i) => new Date(Date.parse(asOf) - 86400000 * i).toISOString();
  const restaurants = names.map((name, i) => ({
    id: String(i),
    name,
    owner: "owner" + i + "@example.test",
    plan: plans[i % 4].name,
    price: plans[i % 4].price,
    state: i === 1 || i === 7 ? "pending" : i === 5 ? "suspended" : "active",
    paid: i % 3 !== 1,
    valid: i !== 8,
    expires: day(i === 8 ? 3 : -(i + 1) * 2),
    created_at: day(i * 2),
    usage_count: 78 + 37 * i,
  }));
  const data = {
    admin: true,
    platform: true,
    asOf,
    memberships: [],
    restaurants,
    plans,
    requests: [
      {
        id: "support",
        email: "team@example.test",
        message: "Request demo",
        created_at: day(1),
      },
    ],
    activity: [130, 212, 163, 274, 255, 338, 412]
      .reverse()
      .map((orders, i) => ({ day: day(i).slice(0, 10), orders })),
    logs: [{ id: 1, restaurant_id: "2", action: "order", created_at: day(0) }],
  };
  const changes = [];
  await p.route("**/api", async (route) => {
    const input = route.request().postDataJSON();
    if (input.action !== "read") changes.push(input);
    if (input.action === "state")
      restaurants.find((r) => r.id === input.id).state = input.state;
    if (input.action === "resolve") data.requests = [];
    await route.fulfill({ json: data });
  });
  const nav = async (label) => {
    if (p.viewportSize().width <= 800)
      await p.click('[aria-label="Toggle sidebar"]');
    await p.click('aside [title="' + label + '"]');
  };
  const snap = async (name) => {
    await p.mouse.move(1, 1);
    await p.waitForTimeout(300);
    await p.screenshot({ path: "/tmp/admin-" + name + ".png" });
  };
  const fits = async () =>
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  await p.goto(
    (process.env.DF_PRODUCT
      ? "http://127.0.0.1:31287"
      : "http://127.0.0.1:3000") + "/dashboard?platform",
  );
  await p.waitForSelector(".adminMetrics");
  await snap("overview");
  await p.click(".adminTasks button:first-child");
  assert.equal(await p.locator("button.adminRow").count(), 2);
  await p.locator("button.adminRow").first().click();
  await p.click("text=Approve restaurant");
  assert.equal(changes.length, 0);
  await p.click("text=Confirm activation");
  await p.waitForSelector(".platformDialog", { state: "detached" });
  assert.equal(changes[0].state, "active");
  await nav("Restaurants");
  await p.click('[aria-label="Next page"]');
  assert.equal(await p.locator("button.adminRow").count(), 6);
  await p.fill(".adminFind input", "olive");
  assert.equal(await p.locator("button.adminRow").count(), 1);
  await p.click("button.adminRow");
  await p.selectOption('[aria-label="Subscription plan"]', "Growth");
  await p.click("text=Record paid month");
  await p.click("text=Confirm paid month");
  await p.waitForSelector(".platformDialog", { state: "detached" });
  assert.equal(changes[1].plan, "Growth");
  await nav("Subscriptions");
  await snap("pricing");
  await p.locator(".planCards button").first().click();
  await p.fill(".platformDialog input", "650");
  await p.click("text=Review price");
  await p.click("text=Confirm price");
  await p.waitForSelector(".platformDialog", { state: "detached" });
  assert.equal(changes[2].price, 650);
  await nav("Analytics");
  await p.selectOption('[aria-label="Date range"]', "30");
  await p.selectOption('[aria-label="Activity metric"]', "New restaurants");
  await nav("Inbox");
  await p.click("text=Resolve");
  await p.waitForSelector("text=No open requests");
  for (const width of [1150, 820, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 860 });
    for (const label of [
      "Audit log",
      "Analytics",
      "Restaurants",
      "Subscriptions",
      "Overview",
    ]) {
      await nav(label);
      await fits();
      if (width === 390 && label === "Subscriptions") {
        assert(await p.locator(".compactExpiry").first().isVisible());
        await snap("renewals");
      }
      if (width === 390 && label === "Overview") {
        await p
          .locator("[data-sonner-toast]")
          .first()
          .waitFor({ state: "hidden" });
        await snap("mobile");
      }
    }
  }
  assert.deepEqual(errors, []);
  console.log("Admin workflows passed");
} finally {
  await browser.close();
}
