const env = process.env;
const account = "a51c79c36c1c24fcad2ec5ab3036bd3d";
const worker = "foodflow-pro-homologacao";
const names = ["FOODFLOW_HOMOLOGATION_CHECK_SECRET", "MP_TEST_ACCESS_TOKEN", "MP_CLIENT_SECRET",
  "MP_WEBHOOK_SECRET", "TOKEN_ENCRYPTION_KEY"] as const;

async function run() {
  const invalid = names.filter((name) => {
    const value = env[name] ?? "";
    if (name === "MP_WEBHOOK_SECRET" || name === "TOKEN_ENCRYPTION_KEY") return !/^[0-9a-f]{64}$/i.test(value);
    if (name === "MP_TEST_ACCESS_TOKEN") return !/^TEST-\S{16,}$/.test(value);
    return !/^\S{32,}$/.test(value);
  });
  if (invalid.length) {
    console.error(`Segredo ausente ou incompatível: ${invalid.join(", ")}`);
    process.exitCode = 1;
    return;
  }
  if (!process.argv.includes("--apply")) {
    console.log("Os segredos de runtime exigidos têm formato válido.");
    return;
  }
  if (env.CLOUDFLARE_ACCOUNT_ID !== account || !env.CLOUDFLARE_API_TOKEN) {
    console.error("Configure a conta autorizada e o token Cloudflare no executor.");
    process.exitCode = 1;
    return;
  }
  for (const name of names) {
    try {
      const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/workers/scripts/${worker}/secrets`, {
        method: "PUT", redirect: "error", signal: AbortSignal.timeout(15_000),
        headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ name, type: "secret_text", text: env[name] }),
      });
      const body = response.ok ? await response.json() as { success?: boolean } : undefined;
      if (response.ok && body?.success === true) {
        console.log(`${name}: atualizado.`);
        continue;
      }
      console.error(`${name}: atualização recusada (HTTP ${response.status}).`);
    } catch {
      console.error(`${name}: API indisponível.`);
    }
    process.exitCode = 1;
    return;
  }
}
await run();

export {};
