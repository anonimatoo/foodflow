import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";

it("mantém a configuração pública de homologação separada e os pagamentos fechados", async () => {
  const defaults = await readFile("wrangler.jsonc", "utf8");
  const config = JSON.parse(await readFile("wrangler.homologacao.jsonc", "utf8"));
  expect(defaults).toContain('"workers_dev": false');
  expect(config.workers_dev).toBe(true);
  expect(config.preview_urls).toBe(false);
  expect(config.compatibility_flags).toContain("nodejs_compat");
  expect(config.hyperdrive).toEqual([{ binding: "NEON_HYPERDRIVE", id: "bf4392be130b4262beee90bb5dd3aabd" }]);
  expect(config.vars).toMatchObject({
    FOODFLOW_REQUIRE_RESTRICTED_DB_ROLE: "true", FOODFLOW_ENVIRONMENT: "homologacao",
    MP_ENVIRONMENT: "sandbox", MP_ENABLE_TEST_PIX: "false", MP_ENABLE_TEST_CARD: "false",
  });
  expect(config.vars.MP_WEBHOOK_URL).toBe(config.vars.APP_URL + "/api/mercado-pago/webhook");
  expect(config.vars.MP_REDIRECT_URI).toBe(config.vars.APP_URL + "/api/mercado-pago/callback");
});

it("recusa segredo do webhook inválido antes de enviar qualquer segredo", () => {
  const fixture = "fixture-value-that-must-never-appear";
  const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/homologation-worker-secrets.ts", "--apply"], {
    encoding: "utf8",
    env: { ...process.env, MP_WEBHOOK_SECRET: fixture, CLOUDFLARE_API_TOKEN: fixture },
  });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("MP_WEBHOOK_SECRET");
  expect(result.stdout + result.stderr).not.toContain(fixture);
});
