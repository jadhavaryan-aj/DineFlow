import {
  Encrypter,
  Decrypter,
  generateIdentity,
  identityToRecipient,
} from "age-encryption";
import { readFile, writeFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { join } from "node:path";
const root = process.env.PGHOST;
const key = join(root, "backup-recovery-key.txt");
const recipient = join(root, "backup-recipient.txt");
const read = async (path) => (await readFile(path, "utf8")).trim();
const command = process.argv[2];
async function main() {
  if (command === "init") {
    const existing = async (path) =>
      read(path).catch((e) => {
        if (e.code !== "ENOENT") throw e;
      });
    const publicKey = await existing(recipient);
    let identity = await existing(key);
    if (!identity) {
      if (publicKey) throw Error("missing private key");
      identity = await generateIdentity();
      await writeFile(key, identity + "\n", { flag: "wx", mode: 0o600 });
    }
    const pub = await identityToRecipient(identity);
    if (!publicKey)
      await writeFile(recipient, pub + "\n", { flag: "wx", mode: 0o600 });
    else if (publicKey !== pub) throw Error("key mismatch");
    return;
  }
  const input = Readable.toWeb(process.stdin);
  if (command === "encrypt") {
    const e = new Encrypter();
    e.addRecipient(await read(recipient));
    await pipeline(Readable.fromWeb(await e.encrypt(input)), process.stdout);
  } else if (command === "decrypt" && !process.stdout.isTTY) {
    const d = new Decrypter();
    d.addIdentity(await read(key));
    await pipeline(Readable.fromWeb(await d.decrypt(input)), process.stdout);
  } else throw Error("unknown action");
}
main().catch(() => {
  console.error(
    "Backup operation failed. Check the archive, permissions and recovery key.",
  );
  process.exitCode = 1;
});
