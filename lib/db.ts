import { PGlite } from "@electric-sql/pglite";
import postgres from "postgres";
import { readFile } from "node:fs/promises";
export const local =
  process.env.NODE_ENV === "test" && !process.env.DATABASE_URL;
// SQL rows are dynamic at the driver boundary.
export type Row = Record<string, any>;
export type Query = (sql: string, args?: unknown[]) => Promise<Row[]>;
const cache = globalThis as typeof globalThis & {
  demoDb?: Promise<PGlite>;
  pool?: ReturnType<typeof postgres>;
};
async function demo() {
  const db = new PGlite();
  for (const file of [
    "roles",
    "migrations/001_core",
    "migrations/002_accounts",
    "migrations/003_access",
    "migrations/005_bar",
    "migrations/006_menu_order",
    "migrations/007_checkout",
    "migrations/008_inventory",
    "seed",
  ])
    await db.exec(
      await readFile(process.cwd() + "/database/" + file + ".sql", "utf8"),
    );
  return db;
}
export async function transaction<T>(
  work: (q: Query) => Promise<T>,
): Promise<T> {
  if (local) {
    const db = await (cache.demoDb ??= demo());
    return db.transaction((tx) =>
      work(async (s, p) => (await tx.query<Row>(s, p)).rows),
    );
  }
  if (!process.env.DATABASE_URL) throw Error("Missing database configuration");
  const pool = (cache.pool ??= postgres(process.env.DATABASE_URL, {
    prepare: false,
    max: 6,
    connect_timeout: 5,
    idle_timeout: 30,
    ssl:
      new URL(process.env.DATABASE_URL).hostname === "127.0.0.1"
        ? false
        : "verify-full",
  }));
  return (await pool.begin(async (tx) => {
    await tx.unsafe("set local search_path=dine,public");
    return work(async (s, p) => Array.from(await tx.unsafe(s, p as never[])));
  })) as T;
}
