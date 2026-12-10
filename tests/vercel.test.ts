import { expect, it } from "vitest";
import { appOrigin, mercadoPagoEndpoints, publishedAppOrigin } from "../src/lib/app-origin";
import { vercelHomologationDatabaseUrl } from "../src/lib/database-url";

it("usa a origem HTTPS configurada e exige que callback e webhook pertençam à mesma implantação", () => {
  const root = "https://foodflow-fixture.vercel.app";
  const env = { APP_URL: root, NEXT_PUBLIC_APP_URL: root + "/",
    MP_REDIRECT_URI: root + "/api/mercado-pago/callback", MP_WEBHOOK_URL: root + "/api/mercado-pago/webhook" };
  expect(publishedAppOrigin(env)).toBe(root);
  expect(mercadoPagoEndpoints(env)).toEqual({ origin: root, callback: env.MP_REDIRECT_URI, webhook: env.MP_WEBHOOK_URL });
  expect(mercadoPagoEndpoints({ ...env, MP_WEBHOOK_URL: root + "/webhook" })).toBeUndefined();
  expect(mercadoPagoEndpoints({ ...env, MP_REDIRECT_URI: "https://elsewhere.test/api/mercado-pago/callback" })).toBeUndefined();
  expect(publishedAppOrigin({ ...env, NEXT_PUBLIC_APP_URL: "https://elsewhere.test" })).toBeUndefined();
  expect(appOrigin({ APP_URL: root + "?query=invalid" })).toBeUndefined();
});

it("bloqueia produção e conexão direta no runtime Vercel de homologação", () => {
  const host = "ep-fixture.c-8.us-east-2.aws.neon.tech";
  const pooled = "postgresql://test@ep-fixture-pooler.c-8.us-east-2.aws.neon.tech/neondb";
  expect(vercelHomologationDatabaseUrl(pooled, host)).toContain("sslmode=verify-full");
  expect(() => vercelHomologationDatabaseUrl(pooled.replace("-pooler", ""), host)).toThrow("pooler");
  expect(() => vercelHomologationDatabaseUrl(pooled.replace("fixture", "elsewhere"), host)).toThrow("homologacao");
  expect(() => vercelHomologationDatabaseUrl(pooled.replace("ep-fixture", "ep-purple-rain-bdcs4a4f"),
    host.replace("ep-fixture", "ep-purple-rain-bdcs4a4f"))).toThrow("homologacao");
});
