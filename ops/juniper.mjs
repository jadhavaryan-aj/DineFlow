import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const baseURL = "http://127.0.0.1:3100";
const barOnly = process.argv.includes("--bar");
const check = process.argv.includes("--check");
const sheet = await readFile(
  join(homedir(), "Library/Application Support/DineFlow/Juniper Social.html"),
  "utf8",
);
const { id, logins, tables } = JSON.parse(
  sheet.match(/<script type="application\/json" id="demo">(.+?)<\/script>/)[1],
);
const browser = await chromium.launch({ channel: "chrome", headless: check });
const windows = new Set();
async function open(width) {
  const p = await browser.newPage({
    baseURL,
    viewport: check ? { width, height: 900 } : null,
  });
  p.setDefaultTimeout(12000);
  await p
    .context()
    .route("**/*", (route) =>
      new URL(route.request().url()).origin === baseURL
        ? route.continue()
        : route.abort(),
    );
  windows.add(p);
  p.on("close", () => {
    windows.delete(p);
    if (!check && !windows.size) void browser.close();
  });
  return p;
}
async function staff(member) {
  const p = await open(member.role === "waiter" ? 390 : 1440);
  await p.goto("/login");
  await p.fill("input[name=email]", member.email);
  await p.fill("input[name=password]", member.password);
  const read = p.waitForResponse(
    (r) =>
      r.url() === baseURL + "/api" &&
      r.request().postDataJSON().action === "read",
  );
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  const data = await (await read).json();
  assert.ok(
    data.restaurant?.id === id &&
      data.role === member.role &&
      !data.admin &&
      !data.blocked,
  );
  if (member.role === "bar")
    await p.getByText("Bar display", { exact: true }).waitFor();
  if (check) assert.equal(data.items.length, 60);
  if (member.role === "owner") assert.equal(data.tables.length, 12);
  if (member.role === "waiter") await p.waitForSelector(".tableMap");
  if (check && member.role === "owner") {
    await p
      .locator("button.metric")
      .filter({ hasText: "Orders today" })
      .click();
    assert.equal(await p.getByLabel("Filter orders").inputValue(), "Today");
    await p.getByText("View bar", { exact: true }).click();
    await p.getByText("Bar display", { exact: true }).waitFor();
    await p.click('aside [title="Kitchen"]');
    await p.getByText("Kitchen display", { exact: true }).waitFor();
    await p.click('aside [title="Menu"]');
    for (const [label, station] of [
      ["Beer", "bar"],
      ["Starters", "kitchen"],
      ["Whisky & whiskey", "bar"],
      ["Main Course", "kitchen"],
    ]) {
      await p.locator("select[name=category]").selectOption({ label });
      assert.equal(
        await p.getByLabel("Preparation station").inputValue(),
        station,
      );
    }
    console.log(
      "Owner station links, order filter and category routing passed",
    );
  }
  console.log(member.email.split("@")[0] + " signed in");
  if (check) {
    await p.request.post("/api", { data: { action: "logout" } });
    await p.close();
  }
}
async function guest() {
  const p = await open(390);
  const openMenu = p.waitForResponse(
    (r) =>
      r.url() === baseURL + "/api" &&
      r.request().postDataJSON().action === "open",
  );
  await p.goto("/menu?table=" + tables[0].token);
  const d = await (await openMenu).json();
  assert.equal(d.restaurant.id, id);
  await p.waitForSelector(".dishTile");
  if (!check) return;
  assert.equal(d.items.length, 60);
  assert.equal(new Set(d.items.map((x) => x.name)).size, 60);

  const groups = new Map(d.categories.map((c) => [c.id, c.name]));
  assert.equal(
    d.items.filter((i) =>
      [
        "House cocktails",
        "Classic cocktails",
        "Long drinks",
        "Zero proof",
      ].includes(groups.get(i.category)),
    ).length,
    20,
  );
  assert.equal(d.items.filter((item) => item.station === "bar").length, 40);
  const bottles = d.items.filter((i) =>
    ["Beer", "Whisky & whiskey", "Gin", "Vodka", "Rum", "Tequila"].includes(
      groups.get(i.category),
    ),
  );
  assert.equal(bottles.length, 20);
  assert.ok(bottles.every((i) => i.station === "bar"));
  assert.equal(new Set(bottles.map((i) => i.image)).size, 20);
  assert.ok(bottles.every((i) => i.image.endsWith("?fit=contain")));
  for (const item of d.items) {
    const img = await p.request.get(item.image);
    assert.ok(
      img.ok() &&
        img.headers()["content-type"].startsWith("image/") &&
        (await img.body()).length > 1000,
    );
  }
  for (const table of tables.slice(1)) {
    const response = await p.request.post("/api", {
      data: { action: "open", token: table.token },
    });
    const menu = await response.json();
    assert.ok(
      menu.restaurant?.id === id &&
        menu.table === table.label &&
        menu.items.length === 60,
    );
  }
  for (const width of [320, 390, 768, 1440]) {
    await p.setViewportSize({ width, height: 900 });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Menu overflow at " + width,
    );
  }
  await p.setViewportSize({ width: 390, height: 844 });
  const scope = async (name, n) => {
    await p
      .locator(".menuScope")
      .getByRole("button", { name, exact: true })
      .click();
    assert.equal(await p.locator(".dishTile").count(), n);
  };
  await scope("Food", 20);
  assert.deepEqual(await p.locator(".courseSection h2").allTextContents(), [
    "Starters",
    "Main Course",
    "Rice & Biryani",
    "Tandoor & Grills",
    "Seafood",
    "Pasta",
  ]);
  await p.screenshot({ path: ".local-db/courses.png" });
  await p
    .locator(".categoryRow")
    .getByText("Main Course", { exact: true })
    .click();
  assert.equal(await p.locator(".dishTile").count(), 4);
  await p.click(".browseMenu");
  await p
    .locator(".coursePicker button")
    .filter({ hasText: "Rice & Biryani" })
    .click();
  assert.equal(await p.locator(".dishTile").count(), 2);
  await p.getByText("Dum Lamb Biryani", { exact: true }).waitFor();
  await scope("Drinks", 40);
  await p.click(".browseMenu");
  await p.locator(".coursePicker button").filter({ hasText: "Beer" }).click();
  assert.equal(await p.locator(".dishTile").count(), 5);
  await scope("All", 60);
  console.log("Menu sections, quick filters and category picker passed");
  await p.fill("[type=search]", "Jameson");
  const checkFit = async (selector) => {
    const image = p.locator(selector).first();
    await image.scrollIntoViewIfNeeded();
    assert.equal(
      await image.evaluate(async (img) => {
        await img.decode();
        return getComputedStyle(img).objectFit;
      }),
      "contain",
    );
  };
  await checkFit(".dishInfo img");
  await p.click('[aria-label="Add Jameson Irish Whiskey"]');
  await checkFit(".sheetBody img");
  await p.screenshot({ path: ".local-db/bottles/mobile.png" });
  console.log("20 distinct bottle images, mobile card and detail fit checked");
  await p.getByText("60 ml pour", { exact: false }).last().click();
  await p.click(".sheetFooter .foodAction");
  assert.match(await p.locator(".cartBar").innerText(), /649/);
  await p.reload();
  await p.waitForSelector(".dishTile");
  console.log("Branded drink routing and large pour price passed");
  await p.click('[aria-label="Add Chicken Lollipop"]');
  await p.check('input[type="checkbox"]');
  await p.click(".sheetFooter .foodAction");
  await p.click('[aria-label="Add Mojito"]');
  await p.click(".sheetFooter .foodAction");
  assert.match(await p.locator(".cartBar").innerText(), /813/);
  console.log(
    "12 tables, 60 images, category counts, responsive menu and ₹813 test cart verified",
  );
}
try {
  for (const member of logins.filter((m) =>
    barOnly ? m.role === "bar" : check || !/[23]@/.test(m.email),
  ))
    await staff(member);
  if (!barOnly) await guest();
  if (!check)
    console.log(
      "Juniper Social is ready. Leave Terminal running. Close the test windows to finish.",
    );
} catch (e) {
  console.error(
    "Demo check failed",
    e.name,
    e.stack
      ?.split("\n")
      .find((l) => l.includes("juniper.mjs"))
      ?.trim() || "Check the service and accounts.",
  );
  process.exitCode = 1;
} finally {
  if (check || process.exitCode) await browser.close();
}
