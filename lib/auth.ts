import { after } from "next/server";
import {
  randomBytes,
  randomInt,
  createHash,
  createHmac,
  createCipheriv,
  createDecipheriv,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";
import { TOTP, Secret } from "otpauth";
import { createTransport } from "nodemailer";
import QR from "qrcode";
import { transaction } from "./db";
import { limit, Throttled } from "./limits";
import { HttpError } from "./http";
import { z } from "zod";

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
function master() {
  const key = Buffer.from(process.env.AUTH_SECRET || "", "hex");
  if (key.length !== 32) throw new Error("Auth key missing");
  return key;
}
function seal(value: string, uid: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", master(), iv);
  cipher.setAAD(Buffer.from(uid));
  const body = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}
function unseal(value: string, uid: string) {
  const buf = Buffer.from(value, "base64"),
    cipher = createDecipheriv("aes-256-gcm", master(), buf.subarray(0, 12));
  cipher.setAAD(Buffer.from(uid));
  cipher.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([
    cipher.update(buf.subarray(28)),
    cipher.final(),
  ]).toString();
}
let running = 0;
const queued: Array<() => void> = [];
async function derive(password: string, salt: string, legacy = false) {
  if (queued.length >= 120) throw new Throttled(5);
  if (running >= 4) await new Promise<void>((done) => queued.push(done));
  else running++;
  try {
    return await new Promise<Buffer>((resolve, reject) =>
      scrypt(
        password,
        salt,
        64,
        { N: 32768, r: 8, p: legacy ? 1 : 3, maxmem: 67108864 },
        (err, key) => (err ? reject(err) : resolve(key)),
      ),
    );
  } finally {
    const next = queued.shift();
    if (next) next();
    else running--;
  }
}
export async function identity() {
  const token = (await cookies()).get("dine_session")?.value;
  if (!token) return null;
  const [row] = await transaction((q) =>
    q(
      "select id,email from logins join profiles on id=user_id join accounts using(user_id) where token_hash=$1 and expires>now() and verified_at is not null and (not admin or otp_confirmed)",
      [hash(token)],
    ),
  );
  return row ? { id: row.id as string, email: row.email as string } : null;
}
const verifyDigest = (email: string, code: string) =>
  createHmac("sha256", master())
    .update("verify:" + email + ":" + code)
    .digest("hex");
async function sendCode(email: string, pin: string, reset: boolean) {
  const smtp = new URL(process.env.SMTP_URL!);
  if (smtp.protocol !== "smtps:") throw Error("SMTPS required");
  const mail = createTransport({
    host: smtp.hostname,
    port: Number(smtp.port || 465),
    secure: true,
    auth: {
      user: decodeURIComponent(smtp.username),
      pass: decodeURIComponent(smtp.password),
    },
    connectionTimeout: 10000,
    socketTimeout: 15000,
  });
  await mail.sendMail({
    from: process.env.EMAIL_FROM,
    to: email,
    subject: reset
      ? "Reset your DineFlow password"
      : "Verify your restaurant account",
    text:
      (reset ? "Password reset code: " : "Verification code: ") +
      pin +
      ". It expires in ten minutes. If you did not request this code, ignore this email.",
  });
}
async function recovery(input: unknown, ip: string, finish: boolean) {
  const { email } = z
    .object({ email: z.email().max(254).toLowerCase() })
    .parse(input);
  const purpose = "reset:" + email;
  if (!finish) {
    if (!process.env.SMTP_URL || !process.env.EMAIL_FROM)
      throw new HttpError(
        503,
        "Recovery email is not configured. Contact the administrator.",
      );
    await limit(["recover", email, 1], ["mail-source", ip, 30]);
    after(async () => {
      try {
        const pin = String(randomInt(10000000, 100000000));
        const rows = await transaction((q) =>
          q(
            "insert into verifications(email,digest,expires) select $1,$2,now()+interval '10 minutes' from accounts a join profiles p on p.id=a.user_id where p.email=$3 and a.verified_at is not null on conflict(email) do update set digest=excluded.digest,expires=excluded.expires,tries=0 returning email",
            [purpose, verifyDigest(purpose, pin), email],
          ),
        );
        if (rows.length) await sendCode(email, pin, true);
      } catch {
        console.error(
          JSON.stringify({
            time: new Date().toISOString(),
            route: "recovery",
            code: "DELIVERY_FAILED",
          }),
        );
      }
    });
    return Response.json({ challenge: "recovery" });
  }
  const { password, code } = z
    .object({
      password: z.string().min(12).max(200),
      code: z.string().regex(/^\d{8}$/),
    })
    .parse(input);
  await limit(["reset", email, 8], ["auth-source", ip, 250]);
  const salt = randomBytes(24).toString("hex");
  const digest = (await derive(password, salt)).toString("hex");
  const ok = await transaction(async (q) => {
    const [entry] = await q(
      "update verifications set tries=tries+1 where email=$1 and expires>now() and tries<5 returning digest",
      [purpose],
    );
    if (
      !entry ||
      !timingSafeEqual(
        Buffer.from(entry.digest),
        Buffer.from(verifyDigest(purpose, code)),
      )
    )
      return false;
    const [user] = await q(
      "update accounts set salt=$1,digest=$2,cost_version=2 from profiles where profiles.id=accounts.user_id and email=$3 and verified_at is not null returning accounts.user_id",
      [salt, digest, email],
    );
    await q("delete from verifications where email=$1", [purpose]);
    if (!user) return false;
    await q("delete from logins where user_id=$1", [user.user_id]);
    return true;
  });
  if (!ok) throw new HttpError(403, "Recovery code expired or incorrect.");
  return Response.json({ reset: true });
}
async function verifyEmail(
  email: string,
  code: string | undefined,
  ip: string,
) {
  if (!code) {
    if (!process.env.SMTP_URL || !process.env.EMAIL_FROM)
      throw new HttpError(
        503,
        "Email verification is not configured. Contact the administrator.",
      );
    await limit(["send", email, 1], ["mail-source", ip, 30]);
    const pin = String(randomInt(10000000, 100000000));
    await transaction(async (q) => {
      await q("delete from verifications where expires<now()");
      await q(
        "insert into verifications(email,digest,expires) values($1,$2,now()+interval '10 minutes') on conflict(email) do update set digest=excluded.digest,expires=excluded.expires,tries=0",
        [email, verifyDigest(email, pin)],
      );
    });
    await sendCode(email, pin, false);
    return Response.json({ challenge: "email" });
  }
  const result = await transaction(async (q) => {
    const [entry] = await q(
      "update verifications set tries=tries+1 where email=$1 and expires>now() and tries<5 returning digest",
      [email],
    );
    if (
      !entry ||
      !timingSafeEqual(
        Buffer.from(entry.digest),
        Buffer.from(verifyDigest(email, code)),
      )
    )
      return false;
    await q("delete from verifications where email=$1", [email]);
    return true;
  });
  if (!result)
    throw new HttpError(403, "Verification code expired or incorrect.");
}
export async function access(action: string, input: unknown, ip: string) {
  if (action === "recover" || action === "reset")
    return recovery(input, ip, action === "reset");
  const jar = await cookies();
  if (action === "logout") {
    await transaction((q) =>
      q("delete from logins where token_hash=$1", [
        hash(jar.get("dine_session")?.value || ""),
      ]),
    );
    jar.delete("dine_session");
    return Response.json({});
  }
  const { email, password, code } = z
    .object({
      email: z.email().max(254).toLowerCase(),
      password: z.string().min(10).max(200),
      code: z
        .string()
        .regex(/^\d{6,8}$/)
        .optional(),
    })
    .parse(input);
  const register = action === "register";
  await limit(
    ["auth-source", ip, 250],
    [register ? "signup" : "signin", email, 10],
  );
  const [account] = await transaction((q) =>
    q(
      "select id,admin,salt,digest,cost_version,verified_at,otp_secret,otp_confirmed from profiles join accounts on user_id=id where email=$1",
      [email],
    ),
  );
  const salt = account?.salt ?? randomBytes(24).toString("hex");
  const legacy = account?.cost_version === 1;
  const key = await derive(password, salt, legacy);
  if (
    register
      ? account
      : !account || !timingSafeEqual(key, Buffer.from(account.digest, "hex"))
  )
    throw new HttpError(
      403,
      "Unable to sign in or register with these details",
    );
  if (!account?.verified_at) {
    const challenge = await verifyEmail(email, code, ip);
    if (challenge) return challenge;
    if (account)
      await transaction((q) =>
        q("update accounts set verified_at=now() where user_id=$1", [
          account.id,
        ]),
      );
  }
  let step: number | undefined;
  if (account?.admin) {
    let encrypted = account.otp_secret;
    if (!encrypted) {
      const [row] = await transaction((q) =>
        q(
          "update accounts set otp_secret=coalesce(otp_secret,$2) where user_id=$1 returning otp_secret",
          [account.id, seal(new Secret({ size: 20 }).base32, account.id)],
        ),
      );
      encrypted = row.otp_secret;
    }
    const otp = new TOTP({
      issuer: process.env.NEXT_PUBLIC_BRAND || "DineFlow",
      label: email,
      secret: unseal(encrypted, account.id),
    });
    if (!code)
      return Response.json(
        {
          challenge: "authenticator",
          qr: account.otp_confirmed
            ? undefined
            : await QR.toDataURL(otp.toString()),
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    const timestamp = Date.now(),
      delta = otp.validate({ token: code, window: 1, timestamp });
    if (delta === null)
      throw new HttpError(403, "Enter a valid authenticator code.");
    step = Math.floor(timestamp / 30000) + delta;
  }
  const digest = legacy ? await derive(password, salt) : key;
  const token = randomBytes(32).toString("hex");
  await transaction(async (q) => {
    let uid = account?.id;
    if (register) {
      const [p] = await q(
        "insert into profiles(id,email) values(gen_random_uuid(),$1) returning id",
        [email],
      );
      uid = p.id;
      await q(
        "insert into accounts(user_id,salt,digest,cost_version,verified_at) values($1,$2,$3,2,now())",
        [uid, salt, digest.toString("hex")],
      );
    } else {
      const [current] = await q(
        "select digest from accounts where user_id=$1 for update",
        [uid],
      );
      if (current?.digest !== account.digest)
        throw new HttpError(403, "Sign in again.");
    }
    if (!register && legacy)
      await q("update accounts set cost_version=2,digest=$2 where user_id=$1", [
        uid,
        digest.toString("hex"),
      ]);
    if (step !== undefined) {
      const updated = await q(
        "update accounts set otp_confirmed=true,last_step=$2 where user_id=$1 and (last_step is null or last_step<$2) returning user_id",
        [uid, step],
      );
      if (!updated.length)
        throw new HttpError(403, "Please wait for a new authenticator code.");
    }
    await q("delete from logins where expires<now()");
    await q("insert into logins(token_hash,user_id) values($1,$2)", [
      hash(token),
      uid,
    ]);
  });
  jar.set("dine_session", token, {
    httpOnly: true,
    sameSite: "strict",
    path: "/",
    maxAge: 43200,
    secure:
      process.env.NODE_ENV === "production" &&
      !/^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.APP_ORIGIN || ""),
  });
  return Response.json({});
}
