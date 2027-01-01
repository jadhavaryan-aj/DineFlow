import { z } from "zod";
import { Throttled } from "./limits";
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function checkOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const expected = process.env.APP_ORIGIN || new URL(req.url).origin;
  if (
    req.headers.get("sec-fetch-site") === "cross-site" ||
    (origin &&
      origin !== expected &&
      !(
        new URL(expected).hostname === "127.0.0.1" &&
        origin === expected.replace("127.0.0.1", "localhost")
      ))
  )
    throw new HttpError(403, "Invalid origin");
}
export function source(req: Request) {
  return process.env.VERCEL
    ? req.headers.get("x-vercel-forwarded-for") || "unknown"
    : "local";
}
export async function bounded(req: Request, max: number) {
  if (Number(req.headers.get("content-length")) > max)
    throw new HttpError(413, "Request too large");
  const reader = req.body?.getReader();
  if (!reader) throw new HttpError(400, "Missing body");
  let size = 0;
  const chunks = [];
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new HttpError(413, "Request too large");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, size);
}
export function failure(e: unknown, route: string) {
  if (e instanceof Throttled)
    return Response.json(
      { error: e.message },
      { status: 429, headers: { "Retry-After": String(e.retry) } },
    );
  if (e instanceof HttpError)
    return Response.json({ error: e.message }, { status: e.status });
  if (e instanceof z.ZodError || e instanceof SyntaxError)
    return Response.json(
      { error: "Check the form fields and try again." },
      { status: 400 },
    );
  const msg = e instanceof Error ? e.message : "";
  if (
    /^(Access denied|This table|Restaurant unavailable|Session expired|Staff must)/.test(
      msg,
    )
  )
    return Response.json({ error: msg }, { status: 403 });
  if (
    /^(Dish unavailable|Trial already|Already settled|Ticket changed|Invalid options|Order exceeds|Subscription changed)/.test(
      msg,
    )
  )
    return Response.json({ error: msg }, { status: 409 });
  const code = (e as { code?: string })?.code;
  if (code === "23505" || code === "23503")
    return Response.json(
      { error: "Conflicting entry. Check your data and retry." },
      { status: 409 },
    );
  const ref = crypto.randomUUID();
  console.error(
    JSON.stringify({
      time: new Date().toISOString(),
      route,
      ref,
      code: code && /^[A-Z0-9_]{3,24}$/.test(code) ? code : "INTERNAL",
    }),
  );
  return Response.json(
    { error: "Service unavailable. Reference " + ref },
    { status: 500 },
  );
}
