import { mailbox } from "./mail-sink.mjs";
// Run only via tests/capacity.sh with an empty, disposable local database.
import { Secret, TOTP } from "otpauth";
import { existsSync } from "node:fs";
import postgres from "postgres";
import {
  createCipheriv,
  randomUUID,
  randomBytes,
  scryptSync,
} from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";

import assert from "node:assert/strict";
const dbName = process.env.DF_SCRATCH;
assert.match(dbName, /^df_capacity_[0-9]+$/);
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, "127.0.0.1");
assert.equal(url.port, "55432");
url.pathname = "/" + dbName;
const db = postgres({
  host: process.env.PGHOST,
  port: 55432,
  database: dbName,
  user: process.env.USER,
  max: 2,
});
assert.equal(url.username, "dine_web");
const root = "http://127.0.0.1:31287";
const sharedWifi = process.env.DF_SHARED_WIFI === "1";
const testKey = randomBytes(32);
let child, mail;
async function start() {
  child = spawn(
    process.execPath,
    existsSync(".next/standalone/server.js")
      ? [".next/standalone/server.js"]
      : [
          "node_modules/next/dist/bin/next",
          "start",
          "-H",
          "127.0.0.1",
          "-p",
          "31287",
        ],
    {
      env: {
        ...process.env,
        ...(sharedWifi ? { VERCEL: "1" } : {}),
        PORT: "31287",
        HOSTNAME: "127.0.0.1",
        APP_ORIGIN: root,
        RAZORPAY_MODE:
          process.env.DF_PRODUCT === "checkout" ? "simulation" : "off",
        RAZORPAY_RESTAURANT_ID: "22222222-2222-4222-8222-222222222222",
        AUTH_SECRET: testKey.toString("hex"),
        SMTP_URL: "",
        ...mail?.env,
        DATABASE_URL: url.href,
        NODE_ENV: "production",
      },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  let output = "";
  child.stdout.on("data", (s) => {
    output += s;
  });
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null)
      throw Error("Local test server failed to start");
    if (output.includes("Ready in")) return;
    await wait(100);
  }
  throw Error("Startup timed out");
}
async function stop(signal) {
  if (child && child.exitCode === null && !child.signalCode) {
    const exited = once(child, "exit");
    child.kill(signal);
    await exited;
  }
}
const call = async (body, cookie = "") => {
  const start = performance.now();
  const res = await fetch(root + "/api", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      cookie,
      ...(sharedWifi ? { "x-vercel-forwarded-for": "192.0.2.42" } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json();
  return {
    status: res.status,
    cookie: res.headers.get("set-cookie")?.split(";")[0],
    data,
    ms: Math.round(performance.now() - start),
  };
};
async function burst(label, task) {
  const start = performance.now();
  const results = await Promise.all(
    Array.from({ length: 100 }, (_, i) => task(i)),
  );
  const times = results.map((r) => r.ms).sort((a, b) => a - b);
  const statuses = {};
  for (const r of results) {
    const key =
      r.status === 400 && r.data.error === "Please wait a minute"
        ? "400 rate limit"
        : r.status;
    statuses[key] = (statuses[key] || 0) + 1;
  }
  console.log(
    JSON.stringify({
      label,
      statuses,
      p50: times[49],
      p95: times[94],
      max: times[99],
      wallMs: Math.round(performance.now() - start),
    }),
  );
  assert.equal(statuses[200], 100, label);
  return results;
}
async function controls() {
  const id = "11111111-1111-4111-8111-111111111111";
  const credentials = {
    action: "login",
    email: "demo@example.test",
    password: randomBytes(20).toString("hex"),
  };
  const salt = randomUUID(),
    digest = scryptSync(credentials.password, salt, 64, {
      N: 32768,
      maxmem: 67108864,
    }).toString("hex");
  await db`insert into dine.accounts(user_id,salt,digest,verified_at) values(${id},${salt},${digest},now())`;
  const challenge = await call(credentials);
  assert.ok(
    challenge.data.qr &&
      !challenge.cookie &&
      challenge.data.challenge === "authenticator",
  );
  const secret = new Secret({ size: 20 }),
    iv = randomBytes(12);
  const box = createCipheriv("aes-256-gcm", testKey, iv);
  box.setAAD(Buffer.from(id));
  const body = Buffer.concat([box.update(secret.base32), box.final()]);
  const fixture = Buffer.concat([iv, box.getAuthTag(), body]).toString(
    "base64",
  );
  await db`update dine.accounts set otp_secret=${fixture} where user_id=${id}`;
  const code = new TOTP({ secret }).generate();
  const login = await call({ ...credentials, code });
  assert.ok(login.cookie);
  assert.equal((await call({ ...credentials, code })).status, 403);
  assert.equal(
    (await call({ action: "read", platform: true }, login.cookie)).data
      .platform,
    true,
  );
  assert.equal(
    (await call({ action: "read" }, login.cookie)).data.role,
    "owner",
  );
  assert.equal(
    (await db`select cost_version from dine.accounts where user_id=${id}`)[0]
      .cost_version,
    2,
  );
  assert.equal(
    (
      await call({
        ...credentials,
        email: "new@example.test",
        action: "register",
      })
    ).status,
    503,
  );
  assert.equal(
    (
      await fetch(root + "/api", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://example.test",
        },
        body: "{}",
      })
    ).status,
    403,
  );
  assert.equal(
    (await call({ action: "read", pad: "a".repeat(55000) })).status,
    413,
  );
  await stop("SIGTERM");
  mail = await mailbox();
  await start();
  const email = "new@example.test";
  assert.equal(
    (await call({ ...credentials, email, action: "register" })).data.challenge,
    "email",
  );
  const pin = await mail.pin();
  const registration = await call({
    ...credentials,
    email,
    action: "register",
    code: pin,
  });
  assert.ok(registration.cookie);
  assert.equal(
    (await db`select count(*)::int n from dine.verifications`)[0].n,
    0,
  );
  assert.equal(
    (await call({ action: "read", platform: true }, registration.cookie))
      .status,
    403,
  );
  const trial = await call(
    { action: "create", name: "Synthetic trial" },
    registration.cookie,
  );
  assert.ok(trial.data.id);
  assert.equal(
    (
      await call(
        { action: "state", platform: true, state: "active", id: trial.data.id },
        login.cookie,
      )
    ).status,
    200,
  );
  assert.equal(
    (await call({ action: "invite", email, role: "waiter" }, login.cookie))
      .status,
    200,
  );
  console.log(
    "Passed simulated email confirmation, trial, admin approval and staff assignment",
  );
  assert.equal(
    (await call({ action: "recover", email })).data.challenge,
    "recovery",
  );
  const reset = {
    action: "reset",
    email,
    password: randomBytes(18).toString("hex"),
    code: await mail.pin(),
  };
  assert.equal((await call(reset)).status, 200);
  assert.equal((await call(reset)).status, 403);
  assert.equal(
    (await call({ action: "read" }, registration.cookie)).status,
    401,
  );
  assert.ok(
    (await call({ ...credentials, email, password: reset.password })).cookie,
  );
  console.log(
    "Local SMTPS verification, recovery, one-use code, revocation and new login passed",
  );
  if (process.env.DF_PRODUCT === "live") {
    const { product } = await import("./product.mjs");
    await product({ db, root, admin: login.cookie });
  }
  await call({ action: "logout" }, login.cookie);
  assert.equal((await call({ action: "read" }, login.cookie)).status, 401);
  console.log(
    "Passed local MFA challenge, confirmation, replay rejection, owner and platform access, password upgrade, mail guard, origin, body limit and logout",
  );
}
try {
  assert.equal((await db`select current_database() as name`)[0].name, dbName);
  if (
    process.env.DF_SUSTAINED === "1" ||
    process.env.DF_PRODUCT === "inventory" ||
    process.env.DF_PRODUCT === "checkout"
  ) {
    const { cp } = await import("node:fs/promises");
    await cp(".next/static", ".next/standalone/.next/static", {
      recursive: true,
    });
    await cp("public", ".next/standalone/public", { recursive: true });
  }
  await start();
  if (process.env.DF_PRODUCT === "inventory") {
    const { inventoryTest } = await import("./inventory.mjs");
    await inventoryTest(db, root, call);
  } else if (process.env.DF_PRODUCT === "checkout") {
    const { checkoutBrowser } = await import("./checkout-browser.mjs");
    await checkoutBrowser(db, root);
  } else if (process.env.DF_GUESTS) {
    const { testGuests } = await import("./guest-capacity.mjs");
    await testGuests(db, call, Number(process.env.DF_GUESTS));
  } else if (process.env.DF_PRODUCT === "screens") {
    let failed = false;
    for (const screen of [
      "landing",
      "menu",
      "service",
      "kitchen",
      "platform",
    ]) {
      const browser = spawn(process.execPath, ["tests/" + screen + ".mjs"], {
        stdio: "inherit",
        env: {
          PATH: process.env.PATH,
          HOME: process.env.HOME,
          TMPDIR: process.env.TMPDIR,
          DF_PRODUCT: "screens",
        },
      });
      const [code] = await once(browser, "exit");
      if (code !== 0) {
        failed = true;
        console.error("Failed", screen);
      }
    }
    assert.ok(!failed, "Screen checks failed");
  } else await controls();
  if (
    !process.env.DF_GUESTS &&
    !process.env.DF_PRODUCT &&
    process.env.CONTROLS_ONLY !== "1"
  ) {
    const users = Array.from({ length: 100 }, (_, i) => ({
      email: "synthetic" + i + "@example.test",
      password: randomBytes(18).toString("hex"),
      id: randomUUID(),
    }));
    const restaurant = "22222222-2222-4222-8222-222222222222";
    const [table] = await db`select * from dine.restaurant_tables`;
    const [dish] = await db`select id from dine.menu_items limit 1`;
    for (const u of users) {
      const salt = randomUUID();
      const digest = scryptSync(u.password, salt, 64, {
        N: 32768,
        p: 3,
        maxmem: 67108864,
      }).toString("hex");
      await db`insert into dine.profiles(id,email) values(${u.id},${u.email})`;
      await db`insert into dine.accounts(user_id,salt,digest,cost_version,verified_at) values(${u.id},${salt},${digest},2,now())`;
      await db`insert into dine.restaurant_members values(${restaurant},${u.id},'waiter')`;
    }
    assert.equal((await call({ action: "read" })).status, 401);
    const logins = await burst("100 valid logins", (i) =>
      call({
        action: "login",
        email: users[i].email,
        password: users[i].password,
      }),
    );
    assert.ok(logins.every((r) => r.cookie));
    const read = (i) => call({ action: "read" }, logins[i].cookie);
    const staff = await burst("100 already authenticated staff", read);
    assert.ok(staff.every((r) => r.data.role === "waiter"));
    const opens = await burst("100 QR opens", () =>
      call({ action: "open", token: table.token }),
    );
    const guest = (i, action) => ({
      action,
      token: table.token,
      session: opens[i].data.session,
    });
    assert.equal(new Set(opens.map((r) => r.data.session)).size, 100);
    await burst("100 guest orders", (i) =>
      call({
        ...guest(i, "order"),
        retry: randomUUID(),
        method: "counter",
        notes: "",
        lines: [{ item: dish.id, extras: [], qty: 1 }],
      }),
    );
    const [before] = await db`select count(*)::int as n from dine.orders`;
    console.log("Committed orders", before.n);
    await burst("100 staff with tickets", read);
    assert.equal(before.n, 100);
    for (let i = 1; i <= 3; i++) {
      if (i > 1) await wait(6000);
      const polls = await burst("100 guest polls " + i, (j) =>
        call(guest(j, "read")),
      );
      assert.ok(polls.every((r) => r.data.orders.length === 1));
    }
    const begin = performance.now();
    for (let i = 0; i <= 10; i++) {
      await wait(Math.max(0, begin + 6000 * i - performance.now()));
      const mixed = await burst("mixed " + i, (j) =>
        j < 15
          ? read(j)
          : call({
              ...guest(j, j === 15 + i ? "call" : "read"),
              kind: "Assistance",
            }),
      );
      assert.ok(
        mixed.every((r, j) => r.data.orders.length === (j < 15 ? 100 : 1)),
      );
    }
    assert.equal(
      (await db`select count(*)::int n from dine.waiter_requests`)[0].n,
      11,
    );
    await stop("SIGKILL");
    const t = performance.now();
    await start();
    const recovery = await read(0);
    assert.equal(recovery.data.orders.length, before.n);
    console.log(
      "Test app restarted manually, existing staff session and committed tickets readable after",
      Math.round(performance.now() - t),
      "ms",
    );
  }
} finally {
  await stop("SIGTERM");
  mail?.close();
  await db.end();
}
