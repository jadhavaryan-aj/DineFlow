import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { randomUUID, randomBytes, scryptSync } from "node:crypto";
export async function product({ db, root, admin }) {
  assert.equal(root, "http://127.0.0.1:31287");
  assert.match(
    (await db`select current_database() as name`)[0].name,
    /^df_capacity_[0-9]+$/,
  );
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const errors = [];
  async function page(width) {
    const p = await browser.newPage({
      baseURL: root,
      viewport: { width, height: 900 },
    });
    p.setDefaultTimeout(14000);
    p.on("pageerror", (e) => errors.push(e.name));
    p.on("response", (r) => {
      if (r.status() >= 400)
        errors.push([r.status(), new URL(r.url()).pathname]);
    });
    return p;
  }
  const click = (p, name) => p.getByText(name, { exact: true }).first().click();
  async function staff(role, width) {
    const p = await page(width);
    const id = randomUUID(),
      email = role + "@example.test",
      password = randomBytes(20).toString("hex"),
      salt = randomUUID();
    const digest = scryptSync(password, salt, 64, {
      N: 32768,
      p: 3,
      maxmem: 67108864,
    }).toString("hex");
    await db`insert into dine.profiles(id,email) values(${id},${email})`;
    await db`insert into dine.accounts(user_id,salt,digest,cost_version,verified_at) values(${id},${salt},${digest},2,now())`;
    await db`insert into dine.restaurant_members values('22222222-2222-4222-8222-222222222222',${id},${role})`;
    await p.goto("/login");
    await p.fill("input[name=email]", email);
    await p.fill("input[name=password]", password);
    await click(p, "Sign in");
    await p.waitForURL("**/dashboard");
    return p;
  }
  try {
    const guest = await page(390);
    await db`update dine.menu_items set station='bar' where name='Masala Chai'`;
    await db`insert into dine.menu_items(restaurant_id,category,name,price,veg,station) select restaurant_id,category,'Kingfisher Premium',249,true,'bar' from dine.menu_items where name='Masala Chai'`;
    const bar = await staff("bar", 1100);
    await bar.getByText("Bar display", { exact: true }).waitFor();
    const kitchen = await staff("kitchen", 1280);
    const waiter = await staff("waiter", 390);
    await waiter.waitForSelector(".tableMap");
    const owner = await page(1440);
    await owner
      .context()
      .addCookies([
        { name: "dine_session", value: admin.split("=")[1], url: root },
      ]);
    await owner.goto("/dashboard");
    await owner.click('aside [title="Tables"]');
    await owner.getByText("Download QR").first().waitFor();
    await owner.click('aside [title="Menu"]');
    await owner.getByText("New dish").waitFor();
    const category = owner.locator("select[name=category]");
    for (const [label, expected] of [
      ["Drinks", "bar"],
      ["Mains", "kitchen"],
    ]) {
      await category.selectOption({ label });
      assert.equal(
        await owner.locator("select[name=station]").inputValue(),
        expected,
      );
    }
    console.log("Owner menu station defaults passed");
    console.log(
      "Restaurant QR, menu and separate kitchen and waiter sign-ins passed",
    );
    await guest.goto("/menu?table=33333333-3333-4333-8333-333333333333");
    await guest.click('[aria-label="Add Butter Chicken"]');
    await guest.check("input[type=checkbox]");
    await guest.click(".sheetFooter .foodAction");
    await guest.click('[aria-label="Add Masala Chai"]');
    await guest.click(".cartBar");
    // Drop the response only after the server has committed the first order.
    let dropped = false;
    await guest.route("**/api", async (route) => {
      if (dropped || route.request().postDataJSON().action !== "order")
        return route.continue();
      const response = await route.fetch();
      assert.equal(response.status(), 200);
      dropped = true;
      await route.abort("failed");
    });
    const lost = guest.waitForEvent("requestfailed", {
      predicate: (req) =>
        req.url() === root + "/api" && req.postDataJSON().action === "order",
    });
    await guest.click(".cartBar");
    await lost;
    assert.ok(dropped);
    await guest.click(".cartBar");
    await guest.waitForSelector(".currentStatus");
    await guest.reload();
    await click(guest, "Orders");
    await guest.waitForSelector(".currentStatus");
    assert.equal(await guest.locator(".currentStatus").count(), 1);
    const neighbour = await page(360);
    const opening = neighbour.waitForResponse(
      (r) =>
        r.url() === root + "/api" &&
        r.request().postDataJSON().action === "open",
    );
    await neighbour.goto(guest.url());
    const opened = await (await opening).json();
    assert.deepEqual(opened.orders, []);
    await click(neighbour, "Orders");
    assert.equal(await neighbour.locator(".currentStatus").count(), 0);
    await neighbour.close();
    console.log(
      "Checkout retry after lost response, reload and separate same-table guest passed",
    );
    await click(guest, "Service");
    await click(guest, "Call waiter");
    await guest.getByText("Waiter called").first().waitFor();
    console.log("Guest checkout and assistance request passed");
    await bar.waitForSelector(".prepTicket");
    await kitchen.waitForSelector(".prepTicket");
    assert.match(await bar.locator(".prepList").innerText(), /Masala Chai/);
    assert.doesNotMatch(await bar.locator(".prepList").innerText(), /Chicken/);
    assert.doesNotMatch(await kitchen.locator(".prepList").innerText(), /Chai/);
    for (const label of ["Accept", "Start mixing", "Mark ready"])
      await bar
        .locator(".prepTicket")
        .getByRole("button", { name: label, exact: true })
        .click();
    await bar.waitForSelector(".awaitPickup");
    await guest.getByText(/Drinks · Ready/).waitFor();
    await click(waiter, "Table 04");
    await click(waiter, "Mark drinks served");
    await waiter.getByText("Mark drinks served").waitFor({ state: "detached" });
    await waiter.keyboard.press("Escape");
    const [partial] = await db`select * from dine.orders`;
    assert.equal(partial.bar_status, "Served");
    assert.equal(partial.kitchen_status, "New");
    assert.notEqual(partial.status, "Served");
    console.log(
      "Independent bar display, separate food and drinks, early drink service passed",
    );
    for (const label of ["Accept", "Start preparing", "Mark ready"])
      await kitchen
        .locator(".prepTicket")
        .getByRole("button", { name: label, exact: true })
        .click();
    await kitchen.waitForSelector(".awaitPickup");
    await guest
      .locator(".currentStatus")
      .filter({ hasText: "Ready" })
      .waitFor();
    console.log("Kitchen transitions and live customer tracking passed");
    await waiter
      .locator(".floorNav button")
      .filter({ hasText: "Requests" })
      .click();
    await click(waiter, "Done");
    await waiter.locator(".finishCall").waitFor({ state: "detached" });
    await waiter
      .locator(".floorNav button")
      .filter({ hasText: "Floor" })
      .click();
    await click(waiter, "Table 04");
    await click(waiter, "Mark food served");
    await waiter.getByText("Mark food served").waitFor({ state: "detached" });
    await click(waiter, "Review payment");
    await click(waiter, "Confirm receipt of ₹483");
    await guest.getByText("Paid", { exact: true }).waitFor();
    await guest
      .locator(".currentStatus")
      .filter({ hasText: "Served" })
      .waitFor();
    await guest.fill('[placeholder="Share feedback"]', "Test meal");
    await click(guest, "Send feedback");
    await guest.waitForFunction(
      () =>
        document.querySelector('[placeholder="Share feedback"]')?.value === "",
    );
    console.log(
      "Waiter request, table service, receipt and customer feedback passed",
    );
    await owner.click('aside [title="Platform"]');
    await owner.click('aside [title="Subscriptions"]');
    await owner.getByText("Plan pricing").first().waitFor();
    const [record] =
      await db`select count(*)::int n,sum(amount)::int total from dine.payments`;
    assert.equal(record.n, 1);
    assert.equal(record.total, 483);
    assert.equal((await db`select count(*)::int n from dine.orders`)[0].n, 1);
    assert.deepEqual(
      (
        await db`select status from dine.order_status_history order by created_at`
      ).map((r) => r.status),
      ["New", "Accepted", "Preparing", "Ready", "Served"],
    );
    assert.equal(
      (await db`select count(*)::int n from dine.waiter_requests where done`)[0]
        .n,
      1,
    );
    assert.equal(
      (
        await db`select count(*)::int n from dine.feedback where message='Test meal'`
      )[0].n,
      1,
    );
    // Real checkout for each basket, then inspect both the staff and owner displays.
    const meal = "Paneer Tikka",
      beer = "Kingfisher Premium";
    await guest.reload();
    for (const basket of [[meal], [beer], [meal, beer]]) {
      for (const name of basket)
        await guest
          .getByRole("button", { name: "Add " + name, exact: true })
          .click();
      await guest.click(".cartBar");
      const committed = guest.waitForResponse(
        (r) =>
          r.url() === root + "/api" &&
          r.request().postDataJSON().action === "order",
      );
      await guest.click(".cartBar");
      assert.equal((await committed).status(), 200);
      await guest.waitForSelector(".currentStatus");
      await click(guest, "Menu");
    }
    const verify = async (p, want, other) => {
      const active = p.locator(".prepTicket");
      await active.nth(1).waitFor();
      assert.equal(await active.count(), 2);
      const lines = await active.locator(".prepList").allTextContents();
      assert.ok(
        lines.every((line) => line.includes(want) && !line.includes(other)),
      );
      return (await active.locator(".prepTop small").allTextContents()).map(
        (t) => t.split(" ·")[0],
      );
    };
    const foodIds = await verify(kitchen, meal, beer);
    const drinkIds = await verify(bar, beer, meal);
    assert.equal(foodIds.filter((id) => drinkIds.includes(id)).length, 1);
    await owner.goto("/dashboard");
    await click(owner, "View bar");
    await verify(owner, beer, meal);
    await owner.click('aside [title="Kitchen"]');
    await verify(owner, meal, beer);
    const routed =
      await db`select total,kitchen_status,bar_status from dine.orders where status='New'`;
    assert.equal(routed.length, 3);
    assert.ok(routed.some((o) => o.kitchen_status === "New" && !o.bar_status));
    assert.ok(routed.some((o) => o.bar_status === "New" && !o.kitchen_status));
    assert.ok(
      routed.some(
        (o) =>
          o.kitchen_status === "New" &&
          o.bar_status === "New" &&
          o.total === 498,
      ),
    );
    console.log(
      "Food-only, beer-only and mixed checkout passed on both staff screens and both owner tabs. One shared mixed bill.",
    );
    assert.deepEqual(errors, []);
    console.log("Platform subscriptions and database reconciliation passed");
  } finally {
    await browser.close();
  }
}
