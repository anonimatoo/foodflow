import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { releaseConnections, withReleaseDatabase } from "./smart-release-db";
import { candidateHomologationHost } from "./neon-management";
import { describeRuntimeError } from "./runtime-role-errors";
import { runtimeRole } from "./runtime-role-checks";

import { account, activeVersionId, authorizeBase, checkConfig, checkVersion, deploymentShape, ensure, hyperdrive, origin,
  ReleaseError, releaseMismatch, releaseReceipt, verifyUnchanged, versionShape, worker, type Active } from "./smart-release-worker";

const configPath = "wrangler.homologacao.jsonc";
const official = "https://github.com/anonimatoo/foodflow.git";
const branch = "refs/heads/feature/fundacao";
const selected = process.argv[2];
let stage = "configuração do destino";

const env: NodeJS.ProcessEnv = { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false",
  CLOUDFLARE_ACCOUNT_ID: account, APP_URL: origin, NEXT_PUBLIC_APP_URL: origin,
  CLOUDFLARE_HOMOLOGATION_URL: origin };

// Use sempre o endpoint público da Cloudflare indicado pela conta fixa acima.
for (const name of ["CLOUDFLARE_API_BASE_URL", "CF_API_BASE_URL", "WRANGLER_API_ENVIRONMENT", "CLOUDFLARE_COMPLIANCE_REGION",
  "WRANGLER_CI_OVERRIDE_NAME", "CLOUDFLARE_ENV", "WRANGLER_ENV",
  "WRANGLER_OUTPUT_FILE_PATH", "WRANGLER_OUTPUT_FILE_DIRECTORY"]) delete env[name];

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
  return run(process.execPath, ["node_modules/wrangler/bin/wrangler.js", ...args, "--config", configPath, "--name", worker], label, subprocessEnv);
}

function checkCheckout() {
  ensure(/^[0-9a-f]{40}$/.test(selected ?? "") &&
    run("git", ["rev-parse", "HEAD"], "Verificação Git").trim() === selected &&
    run("git", ["branch", "--show-current"], "Verificação Git").trim() === "feature/fundacao" &&
    !run("git", ["status", "--porcelain"], "Verificação Git").trim(), "Checkout fora da revisão autorizada.");
}

function checkOfficialHead() {
  checkCheckout();
  const head = run("git", ["ls-remote", "--exit-code", official, branch], "Verificação da branch oficial").trim();
  ensure(head === `${selected}\t${branch}`, "A branch oficial mudou. Confira e autorize o novo SHA antes de repetir.");
}

function isAncestor(base: string, target: string) {
  return spawnSync("git", ["--no-replace-objects", "merge-base", "--is-ancestor", base, target], {
    env, stdio: "ignore", timeout: 10_000,
  }).status === 0;
}

function readVersion(id: string) {
  const version = versionShape.parse(JSON.parse(wrangler(["versions", "view", id, "--json"], "Consulta da versão")));
  ensure(version.id === id, releaseMismatch(selected, version.id, version.annotations?.["workers/tag"],
    "A versão retornada diverge do identificador consultado."));
  return version;
}

function activeVersion(): Active {
  const deployment = deploymentShape.parse(JSON.parse(wrangler(["deployments", "status", "--json"], "Consulta da implantação")));
  return { deployment, version: readVersion(activeVersionId(deployment, selected)) };
}

function checkActiveBindings({ version }: Active) {
  try {
    checkVersion(version);
  } catch (error) {
    if (!(error instanceof ReleaseError)) throw error;
    throw new ReleaseError(releaseMismatch(selected, version.id, version.annotations?.["workers/tag"], error.message));
  }
}

async function uploadVersion() {
  const temp = await mkdtemp(join(tmpdir(), "foodflow-wrangler-"));
  const output = join(temp, "upload.jsonl");
  try {
    wrangler(["versions", "upload", "--tag", selected], "Envio da versão Wrangler", { ...env, WRANGLER_OUTPUT_FILE_PATH: output });
    const events = (await readFile(output, "utf8")).trim().split("\n").map((line) => JSON.parse(line));
    const record = z.object({ worker_name: z.literal(worker), version_id: z.uuid() }).safeParse(
      events.find((event) => event?.type === "version-upload"));
    ensure(record.success, "O Wrangler não identificou a versão enviada para o Worker esperado. Nenhuma troca de tráfego foi iniciada.");
    const version = readVersion(record.data.version_id);
    checkVersion(version);
    ensure(version.annotations?.["workers/tag"] === selected, "A tag da versão enviada diverge do SHA autorizado.");
    return version;
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

async function activateVersion(version: string, receipt: string) {
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/workers/scripts/${worker}/deployments`, {
    method: "POST",
    headers: { authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify({ strategy: "percentage", versions: [{ version_id: version, percentage: 100 }],
      annotations: { "workers/message": receipt } }),
    redirect: "error", signal: AbortSignal.timeout(30_000),
  });
  ensure(response.ok, `A ativação respondeu HTTP ${response.status}. Confira a versão ativa antes de repetir.`);
  const result = z.object({ success: z.literal(true), result: z.object({ id: z.uuid() }) }).safeParse(await response.json());
  ensure(result.success, "A API não confirmou o identificador da implantação. Confira a versão ativa antes de repetir.");
  return result.data.result.id;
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
  const signingKey = env.FOODFLOW_HOMOLOGATION_CHECK_SECRET;
  ensure(env.CLOUDFLARE_API_TOKEN && signingKey && signingKey.length >= 32 &&
    (!process.env.CLOUDFLARE_ACCOUNT_ID || process.env.CLOUDFLARE_ACCOUNT_ID === account), "Configuração administrativa Cloudflare ausente ou divergente.");
  checkOfficialHead();
  checkConfig(JSON.parse(await readFile(configPath, "utf8")));

  stage = "branch e conexões Neon";
  const connection = await releaseConnections(env);
  ensure(connection.urls, connection.error ?? "As conexões Neon não foram confirmadas.");
  console.log("Neon confirmou o endpoint da branch de homologação.");

  const outcome = await withReleaseDatabase(connection.urls, async (db) => {
    stage = "histórico de migrações";
    const pending = await db.pending();
    ensure(pending !== undefined, "Histórico incompatível com a sequência aprovada de 24 a 27 migrações.");
    console.log(`Histórico íntegro · ${pending} migrações pendentes.`);

    stage = "pré-verificação do Worker";
    const active = activeVersion();
    const tag = authorizeBase(active, selected, signingKey, isAncestor);
    checkActiveBindings(active);
    await verifyHyperdriveOrigin();
    run(process.execPath, ["--import", "tsx", "scripts/cloudflare-verify.ts"], "Sonda HTTPS do Worker", env);
    if (tag === selected) {
      ensure(pending === 0, "A versão solicitada está ativa e o banco ainda aponta migrações pendentes.");
      console.log("A revisão solicitada já recebe todo o tráfego. Compilação e publicação dispensadas.");
    } else {
      stage = "compilação OpenNext";
      const buildEnv = { ...env };
      for (const key of Object.keys(buildEnv)) {
        if (/^(DATABASE_|NEON_|CLOUDFLARE_API_TOKEN$|CLOUDINARY_API_|MP_TEST_|MP_CLIENT_SECRET$|MP_WEBHOOK_SECRET$|TOKEN_ENCRYPTION_|FOODFLOW_HOMOLOGATION_CHECK_SECRET$|FOODFLOW_RUNTIME_DB_PASSWORD$)/.test(key)) delete buildEnv[key];
      }
      run("npm", ["run", "build:worker"], "Compilação OpenNext", buildEnv);
      stage = "dry-run";
      const summary = wrangler(["deploy", "--dry-run"], "Dry-run Wrangler", buildEnv);
      const gzip = /gzip:\s*([\d.]+)\s*KiB/.exec(summary);
      ensure(gzip && Number(gzip[1]) < 3072, "O dry-run não confirmou tamanho comprimido abaixo de 3 MiB.");
      console.log(`Dry-run aprovado · ${gzip[1]} KiB comprimidos.`);

      stage = "aplicação controlada das migrações";
      if (pending) {
        checkOfficialHead();
        verifyUnchanged(active, activeVersion(), selected);
        await db.migrate();
      }
      ensure(await db.pending() === 0, "O banco não ficou com as 27 migrações verificadas.");
    }

    stage = "permissões efetivas do runtime";
    const missing = await db.missing();
    ensure(!missing.length, "Matriz de permissões divergente: " + missing.join(", ") + ".");
    let uploaded: ReturnType<typeof readVersion> | undefined;
    let deploymentId = active.deployment.id;
    if (tag !== selected) {
      stage = "publicação do Worker";
      checkOfficialHead();
      verifyUnchanged(active, activeVersion(), selected);
      uploaded = await uploadVersion();
      ensure(await db.pending() === 0, "O histórico do banco divergiu durante o envio da nova versão.");
      checkOfficialHead();
      const recheck = activeVersion();
      verifyUnchanged(active, recheck, selected);
      checkActiveBindings(recheck);
      deploymentId = await activateVersion(uploaded.id, releaseReceipt(signingKey, uploaded.id, selected));
    }

    stage = "versão ativa, segredos e sandbox";
    const published = activeVersion();
    const publishedTag = authorizeBase(published, selected, signingKey, isAncestor);
    checkActiveBindings(published);
    ensure(publishedTag === selected && published.version.id === (uploaded?.id ?? active.version.id) &&
      published.deployment.id === deploymentId, releaseMismatch(selected, published.version.id, publishedTag,
      "A implantação esperada não recebe todo o tráfego."));
    stage = "HTTPS, Hyperdrive, mídia e distribuição de OCR";
    await verifyRuntimeBindings();
    await verifyPublishedAssets();
    verifyUnchanged(published, activeVersion(), selected);
    console.log(`Publicação validada · ${published.version.id} · ${selected}`);
    console.log("27 migrações verificadas · papel restrito · oito segredos presentes · quatro flags desligadas · arquivos OCR disponíveis.");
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
