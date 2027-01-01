import test from "node:test";
import assert from "node:assert/strict";
import { inspect } from "../ops/monitor.mjs";
test("monitor detects stale archives, outages and log growth, and limits repeat notices", () => {
  const now = 1000000000;
  const stats = { "backup-ok": { mtimeMs: now } };
  assert.equal(inspect(now, true, stats).alert, false);
  const down = inspect(now, false, stats);
  assert.equal(down.alert, true);
  assert.equal(inspect(now + 60000, false, stats, down).alert, false);
  assert.equal(inspect(now + 3600000, false, stats, down).alert, true);
  assert.match(
    inspect(now + 27 * 3600000, true, stats).message,
    /backup overdue/,
  );
  assert.match(
    inspect(now, true, { ...stats, "backup-destination.txt": {} }).message,
    /copy overdue/,
  );
  const logs = { ...stats, "web-errors.log": { size: 45 } };
  const first = inspect(now, true, logs);
  assert.equal(first.alert, true);
  assert.equal(inspect(now + 60000, true, logs, first).alert, false);
});
