import { transaction } from "../../../lib/db";
export const dynamic = "force-dynamic";
export async function GET() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      transaction((q) => q("select 1 from accounts limit 1")),
      new Promise((_, reject) => {
        timer = setTimeout(reject, 3000);
      }),
    ]);
    return Response.json(
      { ready: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json(
      { ready: false },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  } finally {
    clearTimeout(timer);
  }
}
