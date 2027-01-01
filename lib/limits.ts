import { createHash } from "node:crypto";
import { transaction } from "./db";
export class Throttled extends Error {
  constructor(public retry = 60 - new Date().getSeconds()) {
    super("Too many requests. Please wait and retry.");
  }
}
export type Limit = [group: string, scope: string, max: number];
// Commit counters separately, including when validation or a business operation fails.
export async function limit(...limits: Limit[]) {
  const minute = Math.floor(Date.now() / 60000);
  const hits = await transaction(async (q) => {
    const counts = [];
    for (const [group, scope] of limits) {
      const key =
        group +
        ":" +
        minute +
        ":" +
        createHash("sha256").update(scope).digest("hex");
      const [r] = await q(
        "insert into limits(key,hits) values($1,1) on conflict(key) do update set hits=limits.hits+1 returning hits",
        [key],
      );
      counts.push(r.hits);
    }
    if (Math.random() < 0.01)
      await q("delete from limits where created_at < now()-interval '2 hours'");
    return counts;
  });
  if (hits.some((n, i) => n > limits[i][2])) throw new Throttled();
}
export async function traffic(
  action: string,
  ip: string,
  user?: string,
  token?: unknown,
  session?: unknown,
) {
  if (action === "contact") return limit(["contact", ip, 15]);
  if (action === "pricing") return limit(["prices", ip, 600]);
  if (user)
    return limit([
      action === "read" ? "staff-read" : "staff-write",
      user,
      action === "read" ? 120 : 60,
    ]);
  if (typeof token !== "string" || token.length !== 36)
    return limit(["unknown", ip, 60]);
  // Self-hosted guests share one source. Budget for 1,000 scans and
  // ten polls each per minute, with headroom for refreshes.
  const shared = ip === "local";
  if (action === "open")
    return limit(
      ["qr-source", ip, shared ? 1500 : 600],
      ["qr-table", token, 150],
    );
  const read = action === "read";
  return limit(
    [
      read ? "read-source" : "write-source",
      ip,
      read ? (shared ? 15000 : 6000) : 1200,
    ],
    [read ? "table-reads" : "table-writes", token, read ? 3000 : 450],
    [
      read ? "guest-reads" : "guest-writes",
      typeof session === "string" ? session : ip,
      read ? 60 : 20,
    ],
  );
}
