import { transaction } from "../../../lib/db";
import { z } from "zod";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return new Response(null, { status: 404 });
  const [row] = await transaction((q) =>
    q("select content from photos where id=$1", [id.data]),
  );
  return row
    ? new Response(new Uint8Array(row.content), {
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "public,max-age=86400",
        },
      })
    : new Response(null, { status: 404 });
}
