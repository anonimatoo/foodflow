import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { releaseConnections, withReleaseDatabase } from "./smart-release-db";
import { candidateHomologationHost } from "./neon-management";
import { describeRuntimeError } from "./runtime-role-errors";
import { runtimeRole } from "./runtime-role-checks";

const account = "a51c79c36c1c24fcad2ec5ab3036bd3d";
const worker = "foodflow-pro-homologacao";
const hyperdrive = "bf4392be130b4262beee90bb5dd3aabd";
const origin = "https://foodflow-pro-homologacao.csevolucao03.workers.dev";
const configPath = "wrangler.homologacao.jsonc";
const approvedBaseTags = new Set(["e10a91161c7c7828a5b262b4126cfd09c497d735", "5c43ff0f1ef77dd123d144f53092214bdc07db36"]);
const previousId = "91361a20-7aa0-41aa-8b14-1260605d0f6a";
const flags = ["PIX", "CARD", "SPLIT", "SUBSCRIPTIONS"].map((name) => "MP_ENABLE_TEST_" + name);
const secretNames = ["MP_TEST_ACCESS_TOKEN", "MP_CLIENT_SECRET", "MP_WEBHOOK_SECRET", "TOKEN_ENCRYPTION_KEY",
  "FOODFLOW_HOMOLOGATION_CHECK_SECRET", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"];
const selected = process.argv[2];
let stage = "configuração do destino";

class ReleaseError extends Error {}

function ensure(value: unknown, reason: string): asserts value {
  if (!value) throw new ReleaseError(reason);
}

const env: NodeJS.ProcessEnv = { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false",
  CLOUDFLARE_ACCOUNT_ID: account, APP_URL: origin, NEXT_PUBLIC_APP_URL: origin,
  CLOUDFLARE_HOMOLOGATION_URL: origin };

function run(command: string, args: string[], label: string, subprocessEnv: NodeJS.ProcessEnv = env) {
  const execution = spawnSync(command, args, { env: subprocessEnv, encoding: "utf8", timeout: 8 * 60_000, maxBuffer: 4 * 1024 * 1024 });
  if (execution.status === 0) return execution.stdout;
  const http = /(?:HTTP|status)\s*[:=]?\s*(401|403|429|5\d{2})\b/i.exec((execution.stderr ?? "") + execution.stdout)?.[1];
  const code = (execution.error as NodeJS.ErrnoException | undefined)?.code;
  if (code === "ETIMEDOUT") throw new ReleaseError(label + " excedeu o tempo limite.");
  if (code === "ENOENT") throw new ReleaseError(label + " não está disponível no terminal.");
  if (http) throw new ReleaseError(label + " retornou HTTP " + http + ".");
  throw new ReleaseError(label + " encerrou com código " + (execution.status ?? execution.signal ?? "desconhecido") + ".");
}

function wrangler(args: string[], label: string, subprocessEnv?: NodeJS.ProcessEnv) {
  return run(process.execPath, ["node_modules/wrangler/bin/wrangler.js", ...args, "--config", configPath], label, subprocessEnv);
}

const uuid = z.uuid();
const traffic = z.object({ versions: z.array(z.object({ version_id: uuid, percentage: z.number() })) });
const versionShape = z.object({ id: uuid, annotations: z.record(z.string(), z.string()).optional(),
  resources: z.object({ bindings: z.array(z.object({ name: z.string(), type: z.string(), text: z.string().optional() })) }),
});

async function activeVersion() {
  const deployment = traffic.parse(JSON.parse(wrangler(["deployments", "status", "--json"], "Consulta da implantação")));
  const active = deployment.versions.filter(({ percentage }) => percentage > 0);
  ensure(active.length === 1 && active[0].percentage === 100, "O tráfego do Worker está dividido ou não há versão ativa.");
  const version = versionShape.parse(JSON.parse(wrangler(["versions", "view", active[0].version_id, "--json"], "Consulta da versão")));
  ensure(version.id === active[0].version_id, "A versão retornada diverge da implantação.");
  return version;
}

function checkVersion(version: z.infer<typeof versionShape>) {
  const all = version.resources.bindings;
  const secrets = secretNames.filter((name) => !all.some((item) => item.name === name && item.type === "secret_text"));
  ensure(!secrets.length, "Segredos esperados ausentes nos metadados: " + secrets.join(", ") + ".");
  const variable = (name: string, text: string) => all.some((binding) => binding.name === name && binding.type === "plain_text" && binding.text === text);
  ensure(variable("FOODFLOW_ENVIRONMENT", "homologacao") && variable("MP_ENVIRONMENT", "sandbox") &&
    flags.every((flag) => variable(flag, "false")), "O sandbox ou uma das quatro flags diverge.");
  const provider = all.find((binding) => binding.name === "MEDIA_PROVIDER");
  ensure(!provider || provider.type === "plain_text" && provider.text === "cloudinary", "O provedor de mídia ativo diverge de Cloudinary.");
}

async function verifyHyperdriveOrigin() {
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/hyperdrive/configs/${hyperdrive}`, {
    headers: { authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}` }, redirect: "error", signal: AbortSignal.timeout(12_000),
  });
  ensure(response.ok, `Consulta de Hyperdrive retornou HTTP ${response.status}.`);
  const data = z.object({ success: z.literal(true), result: z.object({ id: z.literal(hyperdrive),
    origin: z.object({ host: z.literal(candidateHomologationHost), database: z.literal("neondb"), user: z.literal(runtimeRole) }),
    caching: z.object({ disabled: z.literal(true) }),
  }) }).safeParse(await response.json());
  ensure(data.success, "Hyperdrive diverge do host direto, banco, papel restrito ou cache desativado.");
}

async function verifyRuntimeBindings() {
  const response = await fetch(`${origin}/api/internal/homologacao`, {
    headers: { authorization: `Bearer ${env.FOODFLOW_HOMOLOGATION_CHECK_SECRET}` },
    redirect: "error", signal: AbortSignal.timeout(12_000),
  });
  ensure(response.ok, `A sonda autenticada do Worker respondeu HTTP ${response.status}.`);
  const report = z.object({ hyperdrive: z.literal(true), restrictedRole: z.literal(true),
    schemaReady: z.literal(true), mediaAvailable: z.literal(true) }).safeParse(await response.json());
  ensure(report.success, "O Worker não confirmou Hyperdrive, papel restrito, schema e disponibilidade da mídia.");
}

async function verifyPublishedAssets() {
  for (const [file, pattern] of [["worker.min.js", /javascript/], ["tesseract-core-lstm.wasm.js", /javascript/],
    ["por.traineddata.gz", /gzip|octet-stream/]] as const) {
    const result = await fetch(`${origin}/ocr-v7/${file}`, { method: "HEAD", redirect: "error", signal: AbortSignal.timeout(12_000) });
    ensure(result.ok && pattern.test(result.headers.get("content-type") ?? ""), "Recurso OCR indisponível ou com MIME inesperado: " + file + ".");
  }
}

try {
  ensure(/^[0-9a-f]{40}$/.test(selected ?? "") &&
    run("git", ["rev-parse", "HEAD"], "Verificação Git").trim() === selected &&
    run("git", ["branch", "--show-current"], "Verificação Git").trim() === "feature/fundacao" &&
    !run("git", ["status", "--porcelain"], "Verificação Git").trim(), "Checkout fora da revisão autorizada.");
  ensure(env.CLOUDFLARE_API_TOKEN && env.FOODFLOW_HOMOLOGATION_CHECK_SECRET &&
    (!process.env.CLOUDFLARE_ACCOUNT_ID || process.env.CLOUDFLARE_ACCOUNT_ID === account), "Configuração administrativa Cloudflare ausente ou divergente.");
  const config = JSON.parse(await readFile(configPath, "utf8"));
  ensure(config.name === worker && config.account_id === account && config.main === "worker-entry.mjs" &&
    config.assets?.directory === ".open-next/assets" && config.assets.binding === "ASSETS" &&
    config.hyperdrive?.length === 1 && config.hyperdrive[0].id === hyperdrive && config.hyperdrive[0].binding === "NEON_HYPERDRIVE" &&
    config.vars?.FOODFLOW_ENVIRONMENT === "homologacao" && config.vars?.FOODFLOW_REQUIRE_RESTRICTED_DB_ROLE === "true" &&
    config.vars?.APP_URL === origin && config.vars?.NEXT_PUBLIC_APP_URL === origin &&
    config.vars?.MP_ENVIRONMENT === "sandbox" && flags.every((flag) => config.vars[flag] === "false") &&
    (!config.vars.MEDIA_PROVIDER || config.vars.MEDIA_PROVIDER === "cloudinary") &&
    !secretNames.some((name) => name in config.vars) &&
    !config.routes?.length && !config.route && !config.build && !config.env &&
    config.workers_dev === true && config.preview_urls === false,
  "A configuração do Wrangler diverge do Worker de homologação aprovado.");

  stage = "branch e conexões Neon";
  const connection = await releaseConnections(env);
  ensure(connection.urls, connection.error ?? "As conexões Neon não foram confirmadas.");
  console.log("Neon confirmou o endpoint da branch de homologação.");

  const outcome = await withReleaseDatabase(connection.urls, async (db) => {
    stage = "histórico de migrações";
    const pending = await db.pending();
    ensure(pending !== undefined, "Histórico incompatível com a sequência aprovada de 24 a 26 migrações.");
    console.log(`Histórico íntegro · ${pending} migrações pendentes.`);

    stage = "pré-verificação do Worker";
    const active = await activeVersion();
    checkVersion(active);
    await verifyHyperdriveOrigin();
    run(process.execPath, ["--import", "tsx", "scripts/cloudflare-verify.ts"], "Sonda HTTPS do Worker", env);
    const tag = active.annotations?.["workers/tag"];
    ensure(tag === selected || (tag && approvedBaseTags.has(tag)) || (!tag && active.id === previousId),
      "A versão ativa diverge da base aprovada. Nenhuma implantação foi iniciada.");
    if (tag === selected) {
      ensure(pending === 0, "A versão solicitada está ativa e o banco ainda aponta migrações pendentes.");
      console.log("A revisão solicitada já recebe todo o tráfego. Compilação e publicação dispensadas.");
    } else {
      stage = "compilação OpenNext";
      const buildEnv = { ...env };
      for (const key of Object.keys(buildEnv)) {
        if (/^(DATABASE_|NEON_|CLOUDFLARE_API_TOKEN$|CLOUDINARY_API_|MP_TEST_|MP_CLIENT_SECRET$|MP_WEBHOOK_SECRET$|TOKEN_ENCRYPTION_KEY$|FOODFLOW_HOMOLOGATION_CHECK_SECRET$|FOODFLOW_RUNTIME_DB_PASSWORD$)/.test(key)) delete buildEnv[key];
      }
      run("npm", ["run", "build:worker"], "Compilação OpenNext", buildEnv);
      stage = "dry-run";
      const summary = wrangler(["deploy", "--dry-run"], "Dry-run Wrangler", buildEnv);
      const gzip = /gzip:\s*([\d.]+)\s*KiB/.exec(summary);
      ensure(gzip && Number(gzip[1]) < 3072, "O dry-run não confirmou tamanho comprimido abaixo de 3 MiB.");
      console.log(`Dry-run aprovado · ${gzip[1]} KiB comprimidos.`);

      stage = "aplicação controlada das migrações";
      if (pending) await db.migrate();
      ensure(await db.pending() === 0, "O banco não ficou com as 26 migrações verificadas.");
    }

    stage = "permissões efetivas do runtime";
    const missing = await db.missing();
    ensure(!missing.length, "Matriz de permissões divergente: " + missing.join(", ") + ".");
    if (tag !== selected) {
      stage = "publicação do Worker";
      const recheck = await activeVersion();
      ensure(recheck.id === active.id, "O Worker mudou durante a preparação. Confira a versão ativa antes de repetir.");
      wrangler(["deploy", "--tag", selected], "Publicação Wrangler");
    }

    stage = "versão ativa, segredos e sandbox";
    const published = await activeVersion();
    checkVersion(published);
    ensure(published.annotations?.["workers/tag"] === selected, "A revisão esperada ainda não recebe todo o tráfego.");
    stage = "HTTPS, Hyperdrive, mídia e distribuição de OCR";
    await verifyRuntimeBindings();
    await verifyPublishedAssets();
    console.log(`Publicação validada · ${published.id} · ${selected}`);
    console.log("26 migrações verificadas · papel restrito · oito segredos presentes · quatro flags desligadas · arquivos OCR disponíveis.");
  });
  ensure(!("busy" in outcome), "Outra publicação detém a trava de homologação.");
} catch (error) {
  const known: Record<string, string> = {
    ROLE_MISMATCH: "A conexão pooled não autenticou o papel restrito.",
    ROLE_PRIVILEGES_EXCESSIVE: "O papel do runtime tem privilégios excessivos.",
    PERMISSIONS_MISSING: "O papel do runtime não tem as permissões de referência.",
    ENOTFOUND: "O nome do serviço não pôde ser resolvido.",
    EAI_AGAIN: "O DNS não respondeu a tempo.",
    ETIMEDOUT: "A operação de rede atingiu o tempo limite.",
  };
  const code = error && typeof error === "object" ? (error as NodeJS.ErrnoException).code : undefined;
  const description = error instanceof ReleaseError ? error.message
    : error instanceof z.ZodError || error instanceof SyntaxError ? "Formato inesperado na resposta ou configuração."
      : code && Object.hasOwn(known, code) ? known[code] : JSON.stringify(describeRuntimeError(error));
  console.error(`Falha na etapa ${stage}. ${description}`);
  process.exitCode = 1;
}
