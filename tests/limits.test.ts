import test from "node:test";
import assert from "node:assert/strict";
import { limit, Throttled } from "../lib/limits";
import { failure } from "../lib/http";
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
