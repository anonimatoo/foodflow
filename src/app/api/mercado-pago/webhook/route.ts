import { WebhookSignatureValidator } from "mercadopago";
import { z } from "zod";
import { loadOrderByProviderPayment, loadPaymentOrder, reconcilePayment, sandboxReconciliationConfigured } from "@/lib/mercado-pago/payments";

export async function POST(request: Request) {
  const secret = process.env.MP_WEBHOOK_SECRET;
  if (!secret || !sandboxReconciliationConfigured()) return new Response(null, { status: 404 });
  const url = new URL(request.url);
  const topics = [...url.searchParams.getAll("type"), ...url.searchParams.getAll("topic")];
  if (topics.some((topic) => topic !== "payment")) return new Response(null, { status: 204 });
  const orderId = url.searchParams.get("order");
  const paymentIds = url.searchParams.getAll("data.id");
  const paymentId = paymentIds[0];
  const requestId = request.headers.get("x-request-id");
  if ((orderId && !z.uuid().safeParse(orderId).success) || paymentIds.length !== 1 || !/^[1-9][0-9]{0,15}$/.test(paymentId) || !requestId) {
    return new Response(null, { status: 400 });
  }
  try {
    WebhookSignatureValidator.validate({
      xSignature: request.headers.get("x-signature"), xRequestId: requestId, dataId: paymentId, secret, toleranceSeconds: 300,
    });
  } catch {
    return new Response(null, { status: 401 });
  }
  try {
    const record = await loadOrderByProviderPayment(paymentId) ?? (orderId ? await loadPaymentOrder(orderId) : undefined);
    if (!record || (record.charge.providerPaymentId && record.charge.providerPaymentId !== paymentId)) {
      return new Response(null, { status: 404 });
    }
    return new Response(null, { status: await reconcilePayment(record.order, record.charge, paymentId) ? 204 : 503 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
