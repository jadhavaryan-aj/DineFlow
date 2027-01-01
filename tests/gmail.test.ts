import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, stat, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { configure } from "../ops/gmail.mjs";
test("Gmail setup only activates after confirmation and rolls back an unhealthy service", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "df-gmail-"));
  t.after(() => rm(dir, { force: true, recursive: true }));
  const file = join(dir, "mail.env");
  await writeFile(file, "previous");
  let pin = "",
    calls = 0;
  const fixture = (valid: boolean, fail: boolean) =>
    configure({
      dir,
      ask: async (prompt: string) =>
        prompt.startsWith("Gmail")
          ? "setup.fixture@gmail.com"
          : prompt.startsWith("Google")
            ? "abcd efgh ijkl mnop"
            : prompt.startsWith("Send")
              ? "YES"
              : valid
                ? pin
                : "00000000",
      transport: () =>
        ({
          verify: async () => true,
          sendMail: async ({
            text,
            from,
            to,
          }: {
            text: string;
            from: string;
            to: string;
          }) => {
            assert.equal(from, to);
            pin = text.match(/code: (\d{8})/)![1];
            return { accepted: [to] };
          },
        }) as never,
      restart: async () => {
        calls++;
        if (fail && calls === 1) throw Error("down");
      },
    });
  await assert.rejects(fixture(false, false), /CODE/);
  assert.equal(calls, 0);
  assert.equal(await readFile(file, "utf8"), "previous");
  await assert.rejects(fixture(true, true), /RESTART/);
  assert.equal(calls, 2);
  assert.equal(await readFile(file, "utf8"), "previous");
  await fixture(true, false);
  const env = await readFile(file, "utf8");
  assert.ok(
    env.includes("smtp.gmail.com:465") &&
      env.includes("EMAIL_FROM=setup.fixture@gmail.com"),
  );
  assert.equal((await stat(file)).mode & 0o777, 0o600);
});
