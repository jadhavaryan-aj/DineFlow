import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { join } from "node:path";
import { homedir } from "node:os";
import { execFileSync } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { configure } from "./gmail.mjs";
if (!process.stdin.isTTY || !process.stdout.isTTY)
  throw Error("Open in Terminal on your Mac.");
let hidden = false;
const output = new Writable({
  write(chunk, _, done) {
    if (!hidden) process.stdout.write(chunk);
    done();
  },
});
const rl = createInterface({
  input: process.stdin,
  output,
  terminal: true,
  historySize: 0,
});
rl.on("SIGINT", () => {
  rl.close();
  process.exit(1);
});
async function ask(prompt, privateInput = false) {
  process.stdout.write(prompt + " > ");
  hidden = privateInput;
  try {
    return await rl.question("");
  } finally {
    if (hidden) console.log();
    hidden = false;
  }
}
const dir = join(homedir(), "Library/Application Support/DineFlow");
const service = "gui/" + process.getuid() + "/local.dineflow.web";
async function restart() {
  execFileSync("/bin/launchctl", ["kickstart", "-k", service], {
    stdio: "ignore",
    timeout: 15000,
  });
  for (let i = 0; i < 20; i++) {
    await wait(1000);
    try {
      const r = await fetch("http://127.0.0.1:3100/api/health", {
        redirect: "error",
        signal: AbortSignal.timeout(4000),
      });
      if (r.ok && (await r.json()).ready) return;
    } catch {}
  }
  throw Error("HEALTH");
}
try {
  const plist = execFileSync("/bin/launchctl", ["print", service], {
    encoding: "utf8",
  });
  if (!plist.includes("--env-file=" + dir + "/mail.env"))
    throw Error("INSTALL");
  console.log(
    "DineFlow • Gmail setup\nUse a dedicated Gmail account if possible. Enable 2-Step Verification, then create an app password at https://myaccount.google.com/apppasswords\nNever enter your normal Google password. The app password will be saved in a private file on this Mac after you confirm receipt. The local web service will restart. Your owner login will stay unchanged.\n",
  );
  await configure({ dir, ask, restart });
  console.log(
    "Inbox confirmed. DineFlow is ready at http://127.0.0.1:3100/login",
  );
} catch (e) {
  const messages = {
    INSTALL: "Update the supervised app with bash ops/install-local.sh first.",
    GMAIL: "Use an address ending in @gmail.com.",
    FORMAT: "Use a 16-letter Google app password.",
    CANCEL: "Setup cancelled.",
    CODE: "Incorrect or expired code. No change was made.",
    RESTART:
      "The web service failed to start. Previous mail settings restored.",
    ROLLBACK:
      "Check the local web service. Previous mail settings were written back.",
    DELIVERY: "Gmail did not accept the setup email.",
  };
  console.error(
    messages[e.message] ||
      (e.code === "EAUTH"
        ? "Gmail rejected the login. Check the Gmail address and app password."
        : "Setup failed. Check your address, internet connection and Gmail settings."),
  );
  process.exitCode = 1;
} finally {
  rl.close();
}
