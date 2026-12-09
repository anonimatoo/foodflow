import { z } from "zod";

const payload = z.object({ success: z.literal(true), result: z.unknown() });

async function inspect() {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!account || !/^[a-f0-9]{32}$/i.test(account) || !token) {
    throw new Error("Disponibilize CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN no executor protegido.");
  }
  if (account !== "a51c79c36c1c24fcad2ec5ab3036bd3d") throw new Error("Conta fora do escopo de homologação.");

  async function get(path: string, label: string) {
    const response = await fetch(new URL(path, "https://api.cloudflare.com/client/v4/"), {
      headers: { Authorization: `Bearer ${token}` }, redirect: "error", signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) return { label, available: false, status: response.status };
    const json = payload.safeParse(await response.json());
    return { label, available: json.success, status: response.status, result: json.success ? json.data.result : undefined };
  }

  const root = `accounts/${account}`;
  const accountToken = await get(`${root}/tokens/verify`, "Token de conta");
  const activeToken = z.object({ status: z.literal("active") });
  const tokenVerified = activeToken.safeParse(accountToken.result).success ||
    activeToken.safeParse((await get("user/tokens/verify", "Token de usuário")).result).success;

  const probes = await Promise.all([
    get(root, "Leitura da conta"),
    get(`${root}/workers/scripts`, "Leitura de Workers"),
    get(`${root}/hyperdrive/configs`, "Leitura de Hyperdrive"),
    get(`${root}/workers/subdomain`, "Subdomínio workers.dev"),
  ]);
  console.log(JSON.stringify({ tokenVerified, checks: probes.map(({ label, available, status }) => ({ label, available, status })) }, null, 2));
  if (!tokenVerified || probes.some((entry) => !entry.available)) process.exitCode = 1;
}

try {
  await inspect();
} catch (error) {
  if (!process.env.CLOUDFLARE_API_TOKEN || !process.env.CLOUDFLARE_ACCOUNT_ID ||
      process.env.CLOUDFLARE_ACCOUNT_ID !== "a51c79c36c1c24fcad2ec5ab3036bd3d") {
    console.error(error instanceof Error ? error.message : "Configuração Cloudflare incompleta.");
  } else {
    console.error("O preflight da Cloudflare não conseguiu consultar a API.");
  }
  process.exitCode = 1;
}
