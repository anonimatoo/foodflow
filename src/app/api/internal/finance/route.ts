import { createHash, timingSafeEqual } from "node:crypto";
import { reconcileSandboxSubscriptions } from "@/lib/mercado-pago/subscriptions";
import { expireSandboxOrders, reconcileSandboxBatch } from "@/lib/mercado-pago/payments";
import { sendSandboxPaymentReminders } from "@/lib/whatsapp/meta";
import { sandboxSellersDueForRefresh } from "@/lib/mercado-pago/oauth";

const digest = (value: string) => createHash("sha256").update(value).digest();

export async function POST(request: Request) {
  const secret = process.env.FOODFLOW_FINANCE_JOB_SECRET;
  if (!secret || secret.length < 32 || process.env.MP_ENVIRONMENT !== "sandbox") return new Response(null, { status: 404 });
  const authorization = request.headers.get("authorization") ?? "";
  if (!timingSafeEqual(digest(authorization), digest(`Bearer ${secret}`))) return new Response(null, { status: 401 });
  try {
    const examined = await sandboxSellersDueForRefresh(3);
    const expired = await expireSandboxOrders();
    const result = await reconcileSandboxBatch(5);
    const subscriptions = await reconcileSandboxSubscriptions();
    const reminders = await sendSandboxPaymentReminders();
    return Response.json({ ...result, sellersExamined: examined, subscriptions, expired, reminders }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
