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
