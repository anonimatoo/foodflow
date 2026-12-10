import { afterEach, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-foodflow-request-id": "12345678-1234-1234-1234-123456789012" }) }));
vi.mock("next/navigation", () => ({ unstable_rethrow: (error: unknown) => {
  if (error === "redirect") throw error;
} }));

import { auditMutation } from "../src/lib/operation-audit";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("registra etapa e código sanitizados e distingue falha após persistência", async () => {
  vi.stubEnv("FOODFLOW_RUNTIME_AUDIT", "true");
  vi.stubEnv("FOODFLOW_ENVIRONMENT", "homologacao");
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  const result = await auditMutation("stock.change", async (advance) => {
    advance("persistência");
    advance("revalidação");
    throw Object.assign(new Error("credencial-ficticia-privada"), { code: "ECONNRESET" });
  });
  expect(result.error).toContain("foi gravada");
  const message = log.mock.calls[0][0];
  expect(JSON.parse(message)).toMatchObject({
    event: "foodflow.mutation", requestId: "12345678-1234-1234-1234-123456789012",
    phase: "revalidação", persisted: true, failure: { code: "ECONNRESET" },
  });
  expect(message).not.toContain("credencial-ficticia-privada");
});

it("preserva os redirecionamentos do Next e não repete a operação", async () => {
  vi.stubEnv("FOODFLOW_RUNTIME_AUDIT", "true");
  vi.stubEnv("FOODFLOW_ENVIRONMENT", "homologacao");
  const execute = vi.fn().mockRejectedValue("redirect");
  await expect(auditMutation("team.change", execute)).rejects.toBe("redirect");
  expect(execute).toHaveBeenCalledOnce();
});
