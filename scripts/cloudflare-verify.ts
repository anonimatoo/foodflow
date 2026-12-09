import { z } from "zod";
import { mercadoPagoEndpoints, publishedAppOrigin } from "../src/lib/app-origin";

try {
  const origin = new URL(process.env.CLOUDFLARE_HOMOLOGATION_URL ?? "");
  const key = process.env.FOODFLOW_HOMOLOGATION_CHECK_SECRET;
  const configuredOrigin = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL ? publishedAppOrigin() : undefined;
  if (origin.protocol !== "https:" || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash ||
      !key || key.length < 32 || ((process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL) && configuredOrigin !== origin.origin)) {
    throw new Error("Configuração de homologação incompleta ou divergente.");
  }
  const page = await fetch(origin, { redirect: "error", signal: AbortSignal.timeout(12_000) });
  if (!page.ok || !(await page.text()).includes("FoodFlow")) throw new Error("Página inicial indisponível.");

  const response = await fetch(new URL("/api/internal/homologacao", origin), {
    headers: { authorization: `Bearer ${key}` }, redirect: "error", signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) {
    console.error(`A verificação do Worker retornou HTTP ${response.status}.`);
    process.exitCode = 1;
  } else {
    z.object({ hyperdrive: z.literal(true), schemaReady: z.literal(true), restrictedRole: z.literal(true) }).parse(await response.json());
    console.log("Worker HTTPS respondeu com binding Hyperdrive e schema de homologação acessível.");
    const routes = configuredOrigin && mercadoPagoEndpoints();
    console.log(JSON.stringify({ app: origin.origin, callback: routes ? routes.callback : undefined,
      webhook: routes ? routes.webhook : undefined }, null, 2));
  }
} catch {
  console.error("Não foi possível verificar o Worker. Confira a URL HTTPS, o segredo e o binding de homologação.");
  process.exitCode = 1;
}
