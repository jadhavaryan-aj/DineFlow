import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(5000);
  await page.route("**/*", (r) =>
    r.request().url().startsWith("http://127.0.0.1:3100/")
      ? r.continue()
      : r.abort(),
  );
  await page.goto("http://127.0.0.1:3100/login");
  await page.getByText("Forgot password?").click();
  await page.getByPlaceholder("Email").fill("synthetic@example.test");
  await page.route("**/api", (r) =>
    r.fulfill({ json: { challenge: "recovery" } }),
  );
  await page.getByText("Send recovery code").click();
  await page.getByLabel("Verification code").waitFor();
  await page.getByPlaceholder(/New password/).fill("temporary-example-only");
  await page.getByLabel("Verification code").fill("12345678");
  await page.route("**/api", (r) => r.fulfill({ json: { reset: true } }));
  await page.getByText("Update password").click();
  await page.getByPlaceholder("Password", { exact: true }).waitFor();
  console.log("Mobile recovery flow with simulated API passed");
} finally {
  await browser.close();
}
