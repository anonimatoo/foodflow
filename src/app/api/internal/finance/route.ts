import { createHash, timingSafeEqual } from "node:crypto";
import { reconcileSandboxBatch } from "@/lib/mercado-pago/payments";
import { sandboxSellersDueForRefresh } from "@/lib/mercado-pago/oauth";

const digest = (value: string) => createHash("sha256").update(value).digest();

export async function POST(request: Request) {
  const secret = process.env.FOODFLOW_FINANCE_JOB_SECRET;
  if (!secret || secret.length < 32 || process.env.MP_ENVIRONMENT !== "sandbox") return new Response(null, { status: 404 });
  const authorization = request.headers.get("authorization") ?? "";
  if (!timingSafeEqual(digest(authorization), digest(`Bearer ${secret}`))) return new Response(null, { status: 401 });
  try {
    const examined = await sandboxSellersDueForRefresh(3);
    const result = await reconcileSandboxBatch(5);
    return Response.json({ ...result, sellersExamined: examined }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
