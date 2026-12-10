import { afterEach, expect, it, vi } from "vitest";
import { GET } from "../src/app/api/internal/finance/route";
import { reconcileSandboxBatch } from "../src/lib/mercado-pago/payments";

vi.mock("../src/lib/mercado-pago/payments", () => ({
  expireSandboxOrders: vi.fn(async () => 0), reconcileSandboxBatch: vi.fn(async () => ({ checked: 0, updated: 0 })),
}));
vi.mock("../src/lib/mercado-pago/subscriptions", () => ({ reconcileSandboxSubscriptions: vi.fn(async () => 0) }));
vi.mock("../src/lib/mercado-pago/oauth", () => ({ sandboxSellersDueForRefresh: vi.fn(async () => 0) }));
vi.mock("../src/lib/whatsapp/meta", () => ({ sendSandboxPaymentReminders: vi.fn(async () => 0) }));

afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

it("exige Vercel, sandbox e Bearer do cron, e usa lotes curtos", async () => {
  const secret = "fixture-local-sem-validade-remota-123";
  const pending = (authorization?: string) => GET(new Request("https://support.example.test/api/internal/finance", {
    headers: authorization ? { authorization } : {},
  }));
  vi.stubEnv("CRON_SECRET", secret);
  vi.stubEnv("MP_ENVIRONMENT", "sandbox");
  vi.stubEnv("VERCEL", undefined);
  expect((await pending(`Bearer ${secret}`)).status).toBe(404);
  vi.stubEnv("VERCEL", "1");
  expect((await pending()).status).toBe(401);
  expect(reconcileSandboxBatch).not.toHaveBeenCalled();
  expect((await pending(`Bearer ${secret}`)).status).toBe(200);
  expect(reconcileSandboxBatch).toHaveBeenCalledWith(1);
});
