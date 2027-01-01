import postgres from "postgres";
import { randomBytes, scryptSync } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
const admin = postgres({
  host: process.env.PGHOST,
  port: 55432,
  database: "postgres",
  user: process.env.USER,
});
const secret = () => randomBytes(24).toString("hex");
const password = secret(),
  login = secret(),
  salt = secret();
const read = (file) => readFile("database/" + file + ".sql", "utf8");
try {
  await admin.unsafe(await read("roles"));
  await admin.unsafe(
    "create role dine_owner login password '" + password + "'",
  );
  await admin.unsafe("grant dine_app to dine_owner");
  await admin.unsafe("create database dineflow owner dine_owner");
  const url = "postgres://dine_owner:" + password + "@127.0.0.1:55432/dineflow";
  await writeFile(".env.local", "DATABASE_URL=" + url + "\n", {
    flag: "wx",
    mode: 0o600,
  });
  const db = postgres(url);
  try {
    await db.begin(async (tx) => {
      for (const file of [
        "migrations/001_core",
        "migrations/002_accounts",
        "seed",
      ])
        await tx.unsafe(await read(file)).simple();
      const digest = scryptSync(login, salt, 64, {
        N: 32768,
        maxmem: 67108864,
      }).toString("hex");
      await tx`insert into accounts select id,${salt},${digest} from profiles where admin`;
      await writeFile(
        process.env.ROOT + "/owner-login.txt",
        "Email: demo@example.test\nPassword: " + login + "\n",
        { flag: "wx", mode: 0o600 },
      );
    });
    console.log(
      await db`select current_database(),current_user,count(*) from dine.menu_items`,
    );
  } finally {
    await db.end();
  }
} finally {
  await admin.end();
}
await import("./upgrade.mjs");
