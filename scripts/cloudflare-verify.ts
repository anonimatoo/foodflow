import { z } from "zod";

try {
  const origin = new URL(process.env.CLOUDFLARE_HOMOLOGATION_URL ?? "");
  const key = process.env.FOODFLOW_HOMOLOGATION_CHECK_SECRET;
  if (origin.protocol !== "https:" || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash ||
      !key || key.length < 32) throw new Error("Configuração de homologação incompleta.");
  const response = await fetch(new URL("/api/internal/homologacao", origin), {
    headers: { authorization: `Bearer ${key}` }, redirect: "error", signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) {
    console.error(`A verificação do Worker retornou HTTP ${response.status}.`);
    process.exitCode = 1;
  } else {
    z.object({ hyperdrive: z.literal(true), schemaReady: z.literal(true) }).parse(await response.json());
    console.log("Worker HTTPS respondeu com binding Hyperdrive e schema de homologação acessível.");
  }
} catch {
  console.error("Não foi possível verificar o Worker. Confira a URL HTTPS, o segredo e o binding de homologação.");
  process.exitCode = 1;
}
