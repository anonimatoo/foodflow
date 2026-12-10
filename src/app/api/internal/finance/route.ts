import { createHash, timingSafeEqual } from "node:crypto";
import { reconcileSandboxSubscriptions } from "@/lib/mercado-pago/subscriptions";
import { expireSandboxOrders, reconcileSandboxBatch } from "@/lib/mercado-pago/payments";
import { sendSandboxPaymentReminders } from "@/lib/whatsapp/meta";
import { sandboxSellersDueForRefresh } from "@/lib/mercado-pago/oauth";

export const maxDuration = 60;

const digest = (value: string) => createHash("sha256").update(value).digest();

async function execute(request: Request, secret: string | undefined, compact: boolean) {
  if (!secret || secret.length < 32 || process.env.MP_ENVIRONMENT !== "sandbox") return new Response(null, { status: 404 });
  const authorization = request.headers.get("authorization") ?? "";
  if (!timingSafeEqual(digest(authorization), digest(`Bearer ${secret}`))) return new Response(null, { status: 401 });
  try {
    const examined = await sandboxSellersDueForRefresh(compact ? 1 : 3);
    const expired = await expireSandboxOrders();
    const result = await reconcileSandboxBatch(compact ? 1 : 5);
    const subscriptions = await reconcileSandboxSubscriptions(compact ? 1 : 3);
    const reminders = await sendSandboxPaymentReminders(compact ? 1 : 3);
    return Response.json({ ...result, sellersExamined: examined, subscriptions, expired, reminders }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(null, { status: 503 });
  }
}

export function POST(request: Request) {
  return execute(request, process.env.FOODFLOW_FINANCE_JOB_SECRET, process.env.VERCEL === "1");
}

export function GET(request: Request) {
  return execute(request, process.env.VERCEL === "1" ? process.env.CRON_SECRET : undefined, true);
}
