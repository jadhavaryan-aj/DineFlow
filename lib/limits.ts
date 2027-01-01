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
  if (!limits.length) return;
  const keys = limits.map(([group, scope]) =>
    [group, minute, createHash("sha256").update(scope).digest("hex")].join(":"),
  );
  const hits = await transaction(async (q) => {
    // Lock counters in a consistent order and return them in one round trip.
    const rows = await q(
      `insert into limits(key,hits)
       select k, count(*)::int from jsonb_array_elements_text($1::text::jsonb) as v(k)
       group by k order by k
       on conflict(key) do update set hits=limits.hits+excluded.hits
       returning key,hits`,
      [JSON.stringify(keys)],
    );
    if (Math.random() < 0.01)
      await q("delete from limits where created_at < now()-interval '2 hours'");
    return new Map(rows.map((row) => [row.key, row.hits]));
  });
  if (keys.some((key, i) => hits.get(key) > limits[i][2])) throw new Throttled();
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
  // A restaurant's Wi-Fi can put 1,000 guests behind one public IP.
  // Allow ten polls each per minute plus headroom for refreshes.
  if (action === "open")
    return limit(
      ["qr-source", ip, 1500],
      ["qr-table", token, 150],
    );
  const read = action === "read";
  return limit(
    [read ? "read-source" : "write-source", ip, read ? 15000 : 1200],
    [read ? "table-reads" : "table-writes", token, read ? 3000 : 450],
    [
      read ? "guest-reads" : "guest-writes",
      typeof session === "string" ? session : ip,
      read ? 60 : 20,
    ],
  );
}
