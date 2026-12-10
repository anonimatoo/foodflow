import { createHmac, randomUUID } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { POST } from "../src/app/api/mercado-pago/webhook/route";
import { loadPaymentOrder, reconcilePayment } from "../src/lib/mercado-pago/payments";

vi.mock("../src/lib/mercado-pago/payments", () => ({
  sandboxReconciliationConfigured: () => true,
  loadPaymentOrder: vi.fn(),
  loadOrderByProviderPayment: vi.fn(),
  reconcilePayment: vi.fn(),
}));

afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

it("rejeita assinatura adulterada, expirada ou ausente antes de consultar o pedido", async () => {
  const secret = "chave-local-de-teste";
  vi.stubEnv("MP_WEBHOOK_SECRET", secret);
  const orderId = randomUUID();
  const paymentId = "456";
  const requestId = "local-fixture";
  const uri = `https://example.test/api/mercado-pago/webhook?order=${orderId}&data.id=${paymentId}`;
  const headers = (time: number, target = paymentId) => {
    const ts = Math.floor(time / 1000);
    const digest = createHmac("sha256", secret).update(`id:${target};request-id:${requestId};ts:${ts};`).digest("hex");
    return { "x-request-id": requestId, "x-signature": `ts=${ts},v1=${digest}` };
  };
  const post = (signed?: HeadersInit) => POST(new Request(uri, { method: "POST", headers: signed }));
  expect((await post()).status).toBe(400);
  expect((await post(headers(Date.now(), "457"))).status).toBe(401);
  expect((await post(headers(Date.now() - 3600_000))).status).toBe(401);
  expect(loadPaymentOrder).not.toHaveBeenCalled();
  vi.mocked(loadPaymentOrder).mockResolvedValue({ order: { id: orderId }, charge: { providerPaymentId: paymentId } } as never);
  vi.mocked(reconcilePayment).mockResolvedValue(true);
  expect((await post(headers(Date.now()))).status).toBe(204);
  expect(reconcilePayment).toHaveBeenCalledWith({ id: orderId }, { providerPaymentId: paymentId }, paymentId);
});

it("ignora tópicos não suportados sem consultar uma transação", async () => {
  vi.stubEnv("MP_WEBHOOK_SECRET", "chave-local-de-teste");
  const request = new Request("https://example.test/api/mercado-pago/webhook?type=subscription_preapproval", { method: "POST" });
  expect((await POST(request)).status).toBe(204);
  expect(reconcilePayment).not.toHaveBeenCalled();
});
