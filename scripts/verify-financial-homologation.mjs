import { spawnSync } from "node:child_process";

const origin = "https://foodflow-pro-homologacao.csevolucao03.workers.dev";
const [expectedCommit, ...extra] = process.argv.slice(2);
if (!/^[a-f0-9]{40}$/.test(expectedCommit ?? "") || extra.length) {
  console.error("Informe somente o SHA completo do commit esperado.");
  process.exit(1);
}

const env = {
  ...process.env,
  CI: "true",
  APP_URL: origin,
  NEXT_PUBLIC_APP_URL: origin,
  CLOUDFLARE_HOMOLOGATION_URL: origin,
  MP_ENVIRONMENT: "sandbox",
  MP_REDIRECT_URI: origin + "/api/mercado-pago/callback",
  MP_WEBHOOK_URL: origin + "/api/mercado-pago/webhook",
  WRANGLER_SEND_METRICS: "false",
};
const config = ["--config", "wrangler.homologacao.jsonc", "--name", "foodflow-pro-homologacao", "--json"];

function run(command, args) {
  const result = spawnSync(command, args, { env, encoding: "utf8", timeout: 30_000 });
  if (result.status !== 0) throw new Error("Consulta não concluída.");
  return result.stdout;
}

function wrangler(...args) {
  return JSON.parse(run("npx", ["--no-install", "wrangler", ...args, ...config]));
}

function check(label, verify) {
  try {
    verify();
    console.log(label + " · aprovado");
  } catch {
    console.error(label + " · sem confirmação");
    process.exitCode = 1;
  }
}

let version;
check("Implantação ativa", () => {
  const deployment = wrangler("deployments", "status");
  const active = deployment.versions.filter((entry) => entry.percentage > 0);
  if (active.length !== 1 || active[0].percentage !== 100 ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(active[0].version_id)) throw new Error();
  const metadata = wrangler("versions", "view", active[0].version_id);
  if (metadata.id !== active[0].version_id) throw new Error();
  version = metadata;
  console.log("Versão ativa com 100% do tráfego · " + version.id);
});

check("Commit publicado", () => {
  if (version?.annotations?.["workers/tag"] !== expectedCommit) throw new Error();
});

check("Sandbox, quatro flags desativadas e cinco segredos presentes", () => {
  const bindings = version?.resources?.bindings;
  if (!Array.isArray(bindings)) throw new Error();
  const flags = ["PIX", "CARD", "SPLIT", "SUBSCRIPTIONS"].map((method) => "MP_ENABLE_TEST_" + method);
  const secrets = ["MP_TEST_ACCESS_TOKEN", "MP_CLIENT_SECRET", "MP_WEBHOOK_SECRET",
    "TOKEN_ENCRYPTION_KEY", "FOODFLOW_HOMOLOGATION_CHECK_SECRET"];
  const plain = (name, text) => bindings.some((binding) =>
    binding.name === name && binding.type === "plain_text" && binding.text === text);
  if (!plain("MP_ENVIRONMENT", "sandbox") || !flags.every((name) => plain(name, "false")) ||
      !secrets.every((name) => bindings.some((binding) => binding.name === name && binding.type === "secret_text"))) {
    throw new Error();
  }
});

check("HTTPS, Hyperdrive e papel restrito", () => run("npm", ["run", "cloudflare:verify"]));
check("Identidade da credencial sandbox da plataforma", () => run("npm", ["run", "mp:verify"]));
