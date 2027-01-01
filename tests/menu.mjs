import { chromium } from "playwright-core";
import assert from "node:assert/strict";
(async () => {
  const b = await chromium.launch({
    executablePath:
      process.env.CHROME ||
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  });
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    p.setDefaultTimeout(4000);
    p.on("pageerror", (e) => console.log(e.message.slice(0, 180)));
    const snap = async (name) => {
      await p.waitForTimeout(250);
      await p.screenshot({ path: "/tmp/food-" + name + ".png" });
    };
    const fit = async () =>
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    let data;
    await p.route("**/api", async (route) => {
      const req = route.request().postDataJSON();
      if (req.action === "open" || (!data && req.action === "read")) {
        const response = await route.fetch();
        data = await response.json();
        return route.fulfill({ response });
      }
      if (req.action === "order") {
        assert.equal(
          req.lines.reduce((v, l) => v + l.qty * l.price, 0),
          483,
        );
        data.orders = [
          {
            id: "preview",
            total: 483,
            status: "Preparing",
            method: "counter",
            lines: req.lines.map((l) => ({ ...l, id: l.item })),
          },
        ];
      }
      return route.fulfill({ json: data });
    });
    await p.goto(
      (process.env.DF_PRODUCT
        ? "http://127.0.0.1:31287"
        : "http://127.0.0.1:3000") +
        "/menu?table=33333333-3333-4333-8333-333333333333",
    );
    await p.waitForSelector(".dishTile");
    await snap("phone");
    await fit();
    await p.getByText("Veg only").click();
    assert.equal(await p.locator(".animal").count(), 0);
    await p.getByText("Veg only").click();
    await p.click('[aria-label="Add Butter Chicken"]');
    await p.check("input[type=checkbox]");
    await snap("sheet");
    await p.click(".sheetFooter .foodAction");
    await p.click('[aria-label="Add Masala Chai"]');
    await p.click(".cartBar");
    await snap("cart");
    await fit();
    await p.getByText("Service", { exact: true }).click();
    await p.keyboard.press("Escape");
    await p.getByText("Menu", { exact: true }).click();
    await p.fill("[type=search]", "paneer");
    assert.equal(await p.locator(".dishTile").count(), 1);
    await p.fill("[type=search]", "");
    for (const width of [320, 360, 430, 768, 845, 1440]) {
      await p.setViewportSize({ width, height: 910 });
      await fit();
      if (width === 1440) await snap("desk");
      if (width === 320) await snap("small");
    }
    await p.setViewportSize({ width: 390, height: 844 });
    await p.click(".cartBar");
    await p.click(".cartBar");
    await p.waitForSelector(".currentStatus");
    await snap("tracking");
    await fit();
    await p.click('[aria-label="Switch theme"]');
    await snap("night");
    console.log("mobile checkout passed");
  } finally {
    await b.close();
  }
})();
