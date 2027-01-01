import { bounded, failure } from "../../../../lib/http";
import { webhook } from "../../../../lib/razorpay";
export async function POST(req: Request) {
  try {
    await webhook(
      await bounded(req, 262144),
      req.headers.get("x-razorpay-signature"),
    );
    return Response.json({ ok: true });
  } catch (e) {
    return failure(e, "razorpay-webhook");
  }
}
