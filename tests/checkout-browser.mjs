import { chromium } from "playwright-core";
import assert from "node:assert/strict";
export async function checkoutBrowser(db, root) {
  assert.equal(root, "http://127.0.0.1:31287");
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const p = await browser.newPage({
      baseURL: root,
      viewport: { width: 390, height: 844 },
    });
    p.setDefaultTimeout(9000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.name));
    p.on("request", (req) => {
      if (new URL(req.url()).origin !== root) errors.push("Non-local request");
    });
    await p.goto("/menu?table=33333333-3333-4333-8333-333333333333");
    await p.click('[aria-label="Add Punjabi Samosa"]');
    await p.click(".cartBar");
    await p.selectOption(".foodBox select", "simulation");
    await p.click(".cartBar");
    const click = (name) => p.getByRole("button", { name }).click();
    await click(/Test checkout/);
    await click("Cancel");
    await click(/Test checkout/);
    await click("Simulate failure");
    await p.getByText(/still unpaid/).waitFor();
    assert.equal((await db`select * from dine.payments`).length, 0);
    await click(/Test checkout/);
    await click(/Simulate success/);
    await p.getByText(/Test payment successful/).waitFor();
    await p.reload();
    await click("Orders");
    await p.getByText(/Test payment successful/).waitFor();
    const payments = await db`select sandbox,amount from dine.payments`;
    assert.equal(payments.length, 1);
    assert.equal(payments[0].sandbox, true);
    assert.equal(payments[0].amount, 89);
    assert.deepEqual(errors, []);
    console.log(
      "Simulator cancel, failure, retry, success and reload passed. No external traffic.",
    );
  } finally {
    await browser.close();
  }
}
