import { expect, it } from "vitest";
import { databaseUrl } from "../src/lib/database-url";

it("exige Neon remoto com TLS e endpoint direto para migrações", () => {
  const pooled = "postgresql://example:fixture@ep-example-pooler.us-east-2.aws.neon.tech/foodflow";
  expect(databaseUrl(pooled)).toContain("sslmode=verify-full");
  expect(() => databaseUrl(pooled, "migration")).toThrow("conexão direta");
  expect(() => databaseUrl(pooled + "?sslmode=disable")).toThrow("TLS");
  expect(() => databaseUrl("postgresql://db.example.com/database")).toThrow("Neon");
  expect(databaseUrl("postgresql://localhost/foodflow")).toBe("postgresql://localhost/foodflow");
});

it("preserva channel binding obrigatório e protege o endpoint de produção", async () => {
  const { requireHomologationUrls } = await import("../src/lib/database-url");
  const direct = "postgresql://example:fixture@ep-safe.us-east-2.aws.neon.tech/foodflow?sslmode=require&channel_binding=require";
  const pooled = "postgresql://example:fixture@ep-safe-pooler.us-east-2.aws.neon.tech/foodflow";
  expect(databaseUrl(direct, "migration")).toContain("channel_binding=require");
  expect(() => databaseUrl(direct.replace("binding=require", "binding=disable"))).toThrow("channel binding");
  expect(() => databaseUrl(direct.replace("ep-safe", "ep-purple-rain-bdcs4a4f"), "migration")).toThrow("production");
  expect(() => requireHomologationUrls(direct, pooled.replace("ep-safe", "ep-other"), "ep-safe.us-east-2.aws.neon.tech")).toThrow("homologacao");
  expect(requireHomologationUrls(direct, pooled, "ep-safe.us-east-2.aws.neon.tech").pooled).toContain("ep-safe-pooler");
});
