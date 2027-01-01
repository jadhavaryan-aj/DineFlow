import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const p = await browser.newPage({
    baseURL: "http://127.0.0.1:3000",
    viewport: { width: 1440, height: 940 },
  });
  p.on("pageerror", (e) => console.log(e.message.slice(0, 200)));
  p.on("response", async (r) => {
    if (r.status() >= 400)
      console.log(r.status(), r.url(), (await r.text()).slice(0, 200));
  });
  const fits = async () =>
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  await p.goto("/");
  await p.waitForTimeout(1000);
  await p.screenshot({ path: "/tmp/dine-home.png" });
  await fits();
  await p.setViewportSize({ width: 390, height: 844 });
  await fits();
  await p.goto("/menu?table=33333333-3333-4333-8333-333333333333");
  await p
    .getByRole("button", { name: "Add Butter Chicken" })
    .click({ timeout: 18000 });
  await p.getByText(/Add to cart/).click();
  await fits();
  await p.getByText(/View cart/).click();
  await p.getByText(/Place order/).click();
  await p.locator(".currentStatus").first().waitFor();
  console.log("Mobile order passed");
  await p.setViewportSize({ width: 1280, height: 900 });
  await p.goto("/login");
  await p.locator("input[name=email]").fill(process.env.TEST_EMAIL);
  await p.locator("input[name=password]").fill(process.env.TEST_PASSWORD);
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.waitForURL("**/dashboard");
  await p.getByText("Kitchen", { exact: true }).click();
  await p.getByText("Accept", { exact: true }).first().click();
  await p.getByText("Start preparing", { exact: true }).first().waitFor();
  await fits();
  console.log("Kitchen acknowledgement passed");
  await p.getByText("Tables", { exact: true }).click();
  await p.getByText("Download QR").first().waitFor();
  await fits();
  await p.getByText("Menu", { exact: true }).click();
  await p.getByText("New dish").waitFor();
  await fits();
  await p.getByText("Platform", { exact: true }).click();
  await p.getByRole("button", { name: "Subscriptions", exact: true }).click();
  await p.getByText("Plan pricing").waitFor();
  await fits();
  console.log("QR, catalogue and platform passed");
} finally {
  await browser.close();
}
