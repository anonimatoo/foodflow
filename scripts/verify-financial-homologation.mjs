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
  if (result.error?.code === "ETIMEDOUT") throw new Error("timeout do comando");
  if (result.error?.code === "ENOENT") throw new Error("comando indisponível");
  return result;
}

function readJson(output) {
  try { return JSON.parse(output); } catch { throw new Error("resposta inválida"); }
}

function wrangler(...args) {
  const result = run("npx", ["--no-install", "wrangler", ...args, ...config]);
  if (result.status !== 0) {
    const output = result.stdout + result.stderr;
    if (!env.CLOUDFLARE_API_TOKEN && /necessary to set a CLOUDFLARE_API_TOKEN/.test(output)) {
      throw new Error("credencial administrativa da Cloudflare ausente");
    }
    throw new Error("Wrangler encerrou sem confirmar a consulta. Confira acesso de leitura à implantação.");
  }
  return readJson(result.stdout);
}

function check(label, verify) {
  try {
    verify();
    console.log(label + " · aprovado");
  } catch (error) {
    console.error(label + " · " + (error instanceof Error && safeReasons.has(error.message) ? error.message : "resposta inválida"));
    process.exitCode = 1;
  }
}

const identityReasons = {
  credencial_ausente: "credencial sandbox ausente",
  credencial_invalida: "credencial inválida para sandbox",
  timeout: "timeout do Mercado Pago",
  curl_indisponivel: "curl indisponível no terminal",
  erro_dns: "erro DNS",
  erro_tls: "erro TLS",
  erro_transporte: "falha de transporte HTTP",
  resposta_invalida: "resposta inválida",
  identidade_nao_confirmada: "identidade não confirmada",
};
const safeReasons = new Set([
  ...Object.values(identityReasons), "timeout do comando", "comando indisponível",
  "credencial administrativa da Cloudflare ausente",
  "Wrangler encerrou sem confirmar a consulta. Confira acesso de leitura à implantação.",
  "tráfego dividido ou versão ativa ausente", "versão devolvida diverge da versão ativa",
  "commit publicado não identificado (metadados da versão indisponíveis)",
  "commit publicado não identificado (tag ausente)", "tag diverge do SHA esperado",
  "bindings da versão ativa indisponíveis", "ambiente ou flags divergentes, ou segredo obrigatório ausente",
  "diagnóstico HTTPS ou Hyperdrive não confirmado",
]);

let version;
check("Implantação ativa", () => {
  const deployment = wrangler("deployments", "status");
  const active = deployment.versions.filter((entry) => entry.percentage > 0);
  if (active.length !== 1 || active[0].percentage !== 100) throw new Error("tráfego dividido ou versão ativa ausente");
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(active[0].version_id)) throw new Error();
  const metadata = wrangler("versions", "view", active[0].version_id);
  if (metadata.id !== active[0].version_id) throw new Error("versão devolvida diverge da versão ativa");
  version = metadata;
  console.log("Versão ativa com 100% do tráfego · " + version.id);
});

check("Commit publicado", () => {
  if (!version) throw new Error("commit publicado não identificado (metadados da versão indisponíveis)");
  const tag = version.annotations?.["workers/tag"];
  if (!tag) throw new Error("commit publicado não identificado (tag ausente)");
  if (tag !== expectedCommit) throw new Error("tag diverge do SHA esperado");
});

check("Sandbox, quatro flags desativadas e cinco segredos presentes", () => {
  const bindings = version?.resources?.bindings;
  if (!Array.isArray(bindings)) throw new Error("bindings da versão ativa indisponíveis");
  const flags = ["PIX", "CARD", "SPLIT", "SUBSCRIPTIONS"].map((method) => "MP_ENABLE_TEST_" + method);
  const secrets = ["MP_TEST_ACCESS_TOKEN", "MP_CLIENT_SECRET", "MP_WEBHOOK_SECRET",
    "TOKEN_ENCRYPTION_KEY", "FOODFLOW_HOMOLOGATION_CHECK_SECRET"];
  const plain = (name, text) => bindings.some((binding) =>
    binding.name === name && binding.type === "plain_text" && binding.text === text);
  if (!plain("MP_ENVIRONMENT", "sandbox") || !flags.every((name) => plain(name, "false")) ||
      !secrets.every((name) => bindings.some((binding) => binding.name === name && binding.type === "secret_text"))) {
    throw new Error("ambiente ou flags divergentes, ou segredo obrigatório ausente");
  }
});

check("HTTPS, Hyperdrive e papel restrito", () => {
  const result = run(process.execPath, ["--import", "tsx", "scripts/cloudflare-verify.ts"]);
  if (result.status === 0) return;
  const status = /A verificação do Worker retornou HTTP ([45][0-9]{2})\./.exec(result.stderr)?.[1];
  if (status) {
    const reason = "diagnóstico do Worker respondeu HTTP " + status;
    safeReasons.add(reason);
    throw new Error(reason);
  }
  throw new Error("diagnóstico HTTPS ou Hyperdrive não confirmado");
});

check("Identidade da credencial sandbox da plataforma", () => {
  const result = run(process.execPath, ["--import", "tsx", "scripts/mercado-pago-verify.ts", "--json"]);
  const report = readJson(result.stdout);
  const transport = report.transport === "curl_ipv4" ? "curl IPv4" : "Node.js fetch";
  const firstFailure = report.primaryFailure === "timeout" ? "timeout"
    : report.primaryFailure === "erro_dns" ? "erro DNS" : undefined;
  const via = firstFailure ? `${transport} após ${firstFailure} no Node.js fetch` : transport;
  if (result.status === 0 && report.code === "identidade_confirmada") {
    console.log("Transporte da evidência · " + via);
    return;
  }
  const detail = report.code === "erro_http" && Number.isInteger(report.status) && report.status >= 200 && report.status <= 599
    ? "Mercado Pago respondeu HTTP " + report.status
    : Object.hasOwn(identityReasons, report.code) ? identityReasons[report.code] : "resposta inválida";
  const reason = detail + " · " + via;
  safeReasons.add(reason);
  throw new Error(reason);
});

console.log(process.exitCode ? "Resultado consolidado · existem verificações pendentes ou reprovadas." : "Resultado consolidado · aprovado.");
