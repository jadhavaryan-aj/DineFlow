import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  let contact;
  await p.route("**/api", (route) => {
    const data = route.request().postDataJSON();
    if (data.action === "pricing") return route.continue();
    assert.equal(data.action, "contact");
    contact = data;
    return route.fulfill({ json: {} });
  });
  await p.goto(
    (process.env.DF_PRODUCT
      ? "http://127.0.0.1:31287"
      : "http://127.0.0.1:3000") + "/",
  );
  await p.evaluate(() => document.fonts.ready);
  const snap = async (name) => {
    await p.waitForTimeout(400);
    await p.screenshot({
      path: "/tmp/landing-" + name + ".png",
      fullPage: name === "all",
    });
  };
  await snap("desktop");
  await snap("all");
  await p.click('[aria-label="Add Paneer Tikka"]');
  for (const t of ["View cart", "Place order", "Mark ready", "Try again"]) {
    const button = p.locator(".phoneCta");
    assert((await button.innerText()).includes(t));
    await button.click();
  }
  await p.getByRole("button", { name: "Café", exact: true }).click();
  await p.waitForSelector('[aria-label="Add Café Latte"]');
  for (const width of [1280, 1024, 920, 820, 430, 390, 360, 320]) {
    await p.setViewportSize({ width, height: 850 });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (width === 390) await snap("mobile");
  }
  await p.click(".mobileLinks");
  await p.click('#landLinks a[href="#pricing"]');
  await p.click("summary");
  await p.fill("[name=venue]", "Preview café");
  await p.fill("[name=email]", "pilot@example.test");
  await p.click("#demo button");
  await p.waitForSelector("#demo [role=status]");
  assert.match(contact.message, /Preview café/);
  assert.deepEqual(errors, []);
  console.log("Landing checks passed");
} finally {
  await browser.close();
}
