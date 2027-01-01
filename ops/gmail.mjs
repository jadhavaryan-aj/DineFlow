import { randomInt, randomUUID } from "node:crypto";
import { join } from "node:path";
import { readFile, writeFile, rename, unlink } from "node:fs/promises";
import { createTransport } from "nodemailer";
import { z } from "zod";

export async function configure({
  dir,
  ask,
  restart,
  transport = createTransport,
}) {
  const email = z
    .email()
    .max(254)
    .parse(
      (await ask("Gmail address to use as sender and test inbox"))
        .trim()
        .toLowerCase(),
    );
  if (!email.endsWith("@gmail.com")) throw Error("GMAIL");
  const password = (
    await ask("Google app password (16 letters, hidden)", true)
  ).replaceAll(" ", "");
  if (!/^[a-zA-Z]{16}$/.test(password)) throw Error("FORMAT");
  if (
    (await ask(
      "Send one setup email to this Gmail inbox and enable delivery after confirmation? Type YES",
    )) !== "YES"
  )
    throw Error("CANCEL");
  const mail = transport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: email, pass: password },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  const pin = String(randomInt(10000000, 100000000));
  const expiry = Date.now() + 600000;
  await mail.verify();
  const sent = await mail.sendMail({
    from: email,
    to: email,
    subject: "DineFlow email setup",
    text:
      "Your DineFlow setup code: " +
      pin +
      ". Enter it in the setup window on this Mac within 10 minutes. Do not share this code.",
  });
  if (!sent.accepted?.length) throw Error("DELIVERY");
  const answer = (
    await ask("Enter the eight-digit code from your Gmail inbox", true)
  ).trim();
  if (Date.now() > expiry || answer !== pin) throw Error("CODE");
  const file = join(dir, "mail.env");
  const previous = await readFile(file);
  const save = async (bytes) => {
    const temp = file + "." + randomUUID();
    try {
      await writeFile(temp, bytes, { mode: 0o600, flag: "wx" });
      await rename(temp, file);
    } finally {
      await unlink(temp).catch(() => {});
    }
  };
  const smtp =
    "smtps://" +
    encodeURIComponent(email) +
    ":" +
    encodeURIComponent(password) +
    "@smtp.gmail.com:465";
  await save("SMTP_URL=" + smtp + "\nEMAIL_FROM=" + email + "\n");
  try {
    await restart();
  } catch {
    await save(previous);
    try {
      await restart();
    } catch {
      throw Error("ROLLBACK");
    }
    throw Error("RESTART");
  }
}
