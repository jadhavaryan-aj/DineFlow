import { readFile, writeFile, stat, rename } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const root = join(homedir(), "Library/Application Support/DineFlow");
const file = (name) => join(root, name);
async function info(name) {
  try {
    return await stat(file(name));
  } catch (e) {
    if (e.code === "ENOENT") return;
    throw e;
  }
}
export function inspect(now, ready, stats, prev = {}) {
  const issues = [];
  const stale = (name) =>
    !stats[name] || now - stats[name].mtimeMs > 26 * 3600000;
  if (!ready) issues.push("Web or database unavailable");
  if (stale("backup-ok")) issues.push("Database backup overdue");
  if (stats["backup-destination.txt"] && stale("copy-ok"))
    issues.push("Backup copy overdue");
  const sizes = {};
  for (const name of ["web-errors.log", "backup-errors.log"]) {
    sizes[name] = stats[name]?.size || 0;
    if (sizes[name] > (prev.sizes?.[name] ?? 0)) issues.push("Check " + name);
  }
  const message = issues.join(". ");
  const alert =
    !!message && (message !== prev.message || now - prev.notified >= 3600000);
  return {
    time: new Date(now).toISOString(),
    message,
    sizes,
    alert,
    notified: alert ? now : prev.notified || 0,
  };
}
async function run() {
  let ready = false;
  try {
    const response = await fetch("http://127.0.0.1:3100/api/health", {
      signal: AbortSignal.timeout(5000),
      redirect: "error",
    });
    ready = response.ok && (await response.json()).ready === true;
  } catch {}
  const stats = {};
  for (const name of [
    "backup-ok",
    "copy-ok",
    "backup-destination.txt",
    "web-errors.log",
    "backup-errors.log",
  ])
    stats[name] = await info(name);
  const state = "monitor.json";
  const prev = (await info(state))
    ? JSON.parse(await readFile(file(state), "utf8"))
    : {};
  const next = inspect(Date.now(), ready, stats, prev);
  if (next.alert) {
    console.log(next.time, next.message);
    try {
      execFileSync(
        "/usr/bin/osascript",
        [
          "-e",
          'display notification "' + next.message + '" with title "DineFlow"',
        ],
        { timeout: 8000 },
      );
    } catch {
      console.error(next.time, "Notification delivery failed");
      return;
    }
  } else if (!next.message && prev.message)
    console.log(next.time, "Checks cleared");
  await writeFile(file(state + ".next"), JSON.stringify(next) + "\n", {
    mode: 0o600,
  });
  await rename(file(state + ".next"), file(state));
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) void run();
