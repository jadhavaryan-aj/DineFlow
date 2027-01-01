import { bounded, source, checkOrigin, failure } from "../../lib/http";
import { access, identity } from "../../lib/auth";
import { run } from "../../lib/service";
import { z } from "zod";
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
      return Response.json({ error: "JSON required" }, { status: 415 });
    const b = z
      .record(z.string(), z.unknown())
      .parse(JSON.parse((await bounded(req, 50000)).toString("utf8")));
    if (
      typeof b.action === "string" &&
      ["login", "logout", "register", "recover", "reset"].includes(b.action)
    )
      return await access(b.action, b, source(req));
    const needsUser =
      !b.token && b.action !== "contact" && b.action !== "pricing";
    const user = needsUser ? await identity() : null;
    if (needsUser && !user) return Response.json({}, { status: 401 });
    return Response.json(await run(b, user, source(req)));
  } catch (e) {
    return failure(e, "api");
  }
}
