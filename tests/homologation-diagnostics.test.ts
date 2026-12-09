import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";

it("bloqueia o endpoint de produção e nunca imprime a URL ou o token", () => {
  const password = "fixture-private-password";
  const token = "fixture-private-token";
  const env = {
    ...process.env,
    DATABASE_URL: `postgresql://simulated:${password}@ep-purple-rain-bdcs4a4f-pooler.c-8.us-east-2.aws.neon.tech/neondb`,
    CLOUDFLARE_API_TOKEN: token,
    MP_PRODUCTION_ACCESS_TOKEN: token,
    AUTH_SECRET: undefined,
  };
  let report = "";
  try {
    execFileSync(process.execPath, ["--import", "tsx", "scripts/homologation-diagnostics.ts"], { env, encoding: "utf8" });
  } catch (error) {
    report = (error as { stdout: string }).stdout;
  }
  expect(report).toContain("DATABASE_URL\tprodução bloqueada");
  expect(report).toContain("CLOUDFLARE_API_TOKEN\tformato válido");
  expect(report).toContain("MP_PRODUCTION_ACCESS_TOKEN\tprodução bloqueada");
  expect(report).toContain("AUTH_SECRET\tnão exigido");
  expect(report).not.toContain(password);
  expect(report).not.toContain(token);
});
