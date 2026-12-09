import { z } from "zod";
import { mercadoPagoEndpoints, publishedAppOrigin } from "../src/lib/app-origin";

try {
  const origin = publishedAppOrigin();
  const secret = process.env.FOODFLOW_HOMOLOGATION_CHECK_SECRET;
  if (!origin || !secret || secret.length < 32) throw new Error();
  const page = await fetch(origin, { redirect: "error", signal: AbortSignal.timeout(15_000) });
  if (!page.ok || !(await page.text()).includes("FoodFlow")) throw new Error();
  const health = await fetch(new URL("/api/internal/homologacao", origin), {
    headers: { authorization: `Bearer ${secret}` }, redirect: "error", signal: AbortSignal.timeout(15_000),
  });
  if (!health.ok) throw new Error();
  z.object({ vercel: z.literal(true), pooledNeon: z.literal(true), schemaReady: z.literal(true) }).parse(await health.json());
  console.log("Vercel HTTPS respondeu e comprovou acesso ao schema Neon pelo endpoint pooled.");
  const routes = mercadoPagoEndpoints();
  if (routes) console.log(JSON.stringify({ app: origin, callback: routes.callback, webhook: routes.webhook }, null, 2));
} catch {
  console.error("A homologação remota ainda não foi confirmada. Confira a origem, os segredos e a conexão Neon.");
  process.exitCode = 1;
}
