import test from "node:test";
import assert from "node:assert/strict";
import { limit, Throttled, traffic } from "../lib/limits";
import { failure } from "../lib/http";
test("shared Wi-Fi still limits each QR and each guest independently", async (t) => {
  const now = Date.now();
  t.mock.method(Date, "now", () => now);
  const ip = "192.0.2.42";
  const table = crypto.randomUUID();
  const session = crypto.randomUUID();
  for (let i = 0; i < 150; i++)
    await traffic("open", ip, undefined, table);
  await assert.rejects(traffic("open", ip, undefined, table), Throttled);
  await traffic("open", ip, undefined, crypto.randomUUID());
  for (const [action, max] of [["read", 60], ["order", 20]] as const) {
    for (let i = 0; i < max; i++)
      await traffic(action, ip, undefined, table, session);
    await assert.rejects(traffic(action, ip, undefined, table, session), Throttled);
    await traffic(action, ip, undefined, table, crypto.randomUUID());
  }
});
test("limits persist across rejections and separate callers", async (t) => {
  t.mock.method(Date, "now", () => 180000);
  await limit(["read", "guest-one", 1]);
  for (let i = 0; i < 2; i++) {
    await assert.rejects(limit(["read", "guest-one", 1]), (e: unknown) => {
      assert.ok(e instanceof Throttled);
      const response = failure(e, "test");
      assert.equal(response.status, 429);
      assert.ok(Number(response.headers.get("Retry-After")) > 0);
      return true;
    });
  }
  await limit(["read", "guest-two", 1]);
  await limit(["write", "guest-one", 1]);
});
