import { bounded, checkOrigin, failure } from "../../../lib/http";
import { limit } from "../../../lib/limits";
import { identity } from "../../../lib/auth";
import { transaction } from "../../../lib/db";
import sharp from "sharp";
import { z } from "zod";
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const user = await identity();
    const tenant = z.uuid().safeParse(req.headers.get("x-restaurant"));
    const length = Number(req.headers.get("content-length"));
    if (!user || !tenant.success || !length || length > 4194304)
      return new Response(null, { status: 400 });
    await limit(["upload", user.id, 20]);
    const allowed = await transaction((q) =>
      q(
        "select 1 from restaurant_members m join restaurants r on r.id=m.restaurant_id join subscriptions s on s.restaurant_id=r.id where r.id=$1 and user_id=$2 and role in ('owner','manager') and state='active' and s.expires>now()",
        [tenant.data, user.id],
      ),
    );
    if (!allowed.length) return new Response(null, { status: 403 });
    const raw = await bounded(req, 4194304);
    let bytes;
    try {
      const photo = sharp(raw, {
        limitInputPixels: 20000000,
      });
      if (!["png", "jpeg", "webp"].includes((await photo.metadata()).format))
        throw Error();
      bytes = await photo
        .rotate()
        .resize({ width: 1200, withoutEnlargement: true })
        .webp()
        .toBuffer();
    } catch {
      return new Response(null, { status: 400 });
    }
    const [row] = await transaction((q) =>
      q(
        "insert into photos(restaurant_id,content) select r.id,$1 from restaurants r join restaurant_members m on m.restaurant_id=r.id join subscriptions s on s.restaurant_id=r.id where r.id=$2 and user_id=$3 and role in ('owner','manager') and state='active' and s.expires>now() returning id",
        [bytes, tenant.data, user.id],
      ),
    );
    return row
      ? Response.json({ image: "/photos/" + row.id })
      : new Response(null, { status: 403 });
  } catch (e) {
    return failure(e, "photo");
  }
}
