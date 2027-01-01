// One-time upgrade of the original local database. No generated secrets are printed.
import postgres from "postgres";
import { randomBytes } from "node:crypto";
import { readFile, writeFile, rename, chmod } from "node:fs/promises";
import { join } from "node:path";
const root = process.env.ROOT;
const secret = () => randomBytes(32).toString("hex");
const old = await readFile(".env.local", "utf8");
if (
  !/^DATABASE_URL=postgres:\/\/dine_owner:[a-z0-9]+@127\.0\.0\.1:55432\/dineflow\s*$/.test(
    old,
  )
)
  throw Error("Expected the original local installation");
const db = postgres({
  host: root,
  port: 55432,
  database: "dineflow",
  user: process.env.USER,
});
const owner = secret(),
  app = secret(),
  key = secret();
const creds = join(root, "database-access.txt");
const next =
  "DATABASE_URL=postgres://dine_web:" +
  app +
  "@127.0.0.1:55432/dineflow\nAUTH_SECRET=" +
  key +
  "\nAPP_ORIGIN=http://127.0.0.1:3000\n";
try {
  await db.begin(async (q) => {
    await q.unsafe(
      "create role dine_web login noinherit password '" + app + "'",
    );
    await q.unsafe("grant dine_app to dine_web with inherit false");
    await q.unsafe("set local role dine_owner");
    for (const name of [
      "003_access",
      "004_runtime",
      "005_bar",
      "006_menu_order",
      "007_checkout",
      "008_inventory",
    ])
      await q
        .unsafe(await readFile("database/migrations/" + name + ".sql", "utf8"))
        .simple();
    await q.unsafe("reset role");
    await q.unsafe("alter role dine_owner password '" + owner + "'");
    await writeFile(
      creds,
      "DBeaver login: dine_owner\nPassword: " + owner + "\n",
      { mode: 0o600, flag: "wx" },
    );
    await writeFile(".env.local.next", next, { mode: 0o600, flag: "wx" });
  });
  await rename(".env.local.next", ".env.local");
  await chmod(".env.local", 0o600);
  console.log("Migrated access controls and credentials");
} catch (e) {
  console.error(
    "Upgrade failed",
    e.code,
    e.message?.replace(/[a-f0-9]{48,}/g, "[redacted]"),
  );
  process.exitCode = 1;
} finally {
  await db.end();
}
