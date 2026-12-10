import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export const account = "a51c79c36c1c24fcad2ec5ab3036bd3d";
export const worker = "foodflow-pro-homologacao";
export const hyperdrive = "bf4392be130b4262beee90bb5dd3aabd";
export const origin = "https://foodflow-pro-homologacao.csevolucao03.workers.dev";
export const flags = ["PIX", "CARD", "SPLIT", "SUBSCRIPTIONS"].map((name) => "MP_ENABLE_TEST_" + name);
export const secretNames = ["MP_TEST_ACCESS_TOKEN", "MP_CLIENT_SECRET", "MP_WEBHOOK_SECRET", "TOKEN_ENCRYPTION_KEY",
  "FOODFLOW_HOMOLOGATION_CHECK_SECRET", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"];

// Esta versão foi publicada pelo procedimento anterior e validada pelo proprietário.
const initialRelease = {
  sha: "f249c58b3baa1220c49a1141671669dab49ef657",
  version: "550b24fd-bc86-48c3-affc-3741b9e8baa0",
};
const shaPattern = /^[0-9a-f]{40}$/;
const receiptPrefix = "foodflow-homologacao:v1:";
const annotations = z.record(z.string(), z.string()).optional();
export const deploymentShape = z.object({
  id: z.uuid(),
  annotations,
  versions: z.array(z.object({ version_id: z.uuid(), percentage: z.number().min(0).max(100) })),
});
export const versionShape = z.object({
  id: z.uuid(), annotations,
  resources: z.object({ bindings: z.array(z.object({
    name: z.string(), type: z.string(), text: z.string().optional(),
  })) }),
});
export type Version = z.infer<typeof versionShape>;
export type Deployment = z.infer<typeof deploymentShape>;
export type Active = { deployment: Deployment; version: Version };

export class ReleaseError extends Error {}

export function ensure(value: unknown, reason: string): asserts value {
  if (!value) throw new ReleaseError(reason);
}

export function releaseMismatch(selected: string, version: string, tag: string | undefined, reason: string) {
  const safeTag = tag === undefined ? "ausente" : shaPattern.test(tag) ? tag : "formato inválido";
  return `Commit esperado ${selected}. Tag ativa ${safeTag}. Versão remota ${version}. ${reason} Confira a implantação e o registro do Worker de homologação antes de repetir.`;
}

export function activeVersionId(deployment: Deployment, selected: string) {
  const active = deployment.versions.filter(({ percentage }) => percentage > 0);
  ensure(active.length === 1 && active[0].percentage === 100,
    releaseMismatch(selected, active.map(({ version_id }) => version_id).slice(0, 3).join(", ") || "ausente", undefined,
      "O tráfego está dividido ou não há versão com 100%. A tag não pôde ser determinada."));
  return active[0].version_id;
}

export function releaseReceipt(key: string, version: string, sha: string) {
  return receiptPrefix + createHmac("sha256", key).update(JSON.stringify([receiptPrefix, account, worker, origin, version, sha])).digest("hex");
}

export function authorizeBase(active: Active, selected: string, key: string, isAncestor: (base: string, target: string) => boolean) {
  const tag = active.version.annotations?.["workers/tag"];
  const reject = (reason: string) => releaseMismatch(selected, active.version.id, tag, reason);
  ensure(tag && shaPattern.test(tag), reject("A versão ativa não tem tag com SHA completo."));
  const receipt = active.deployment.annotations?.["workers/message"] ?? "";
  const signed = releaseReceipt(key, active.version.id, tag);
  const signedReceipt = receipt.length === signed.length && Buffer.byteLength(receipt) === signed.length &&
    timingSafeEqual(Buffer.from(receipt), Buffer.from(signed));
  ensure(signedReceipt || (active.version.id === initialRelease.version && tag === initialRelease.sha),
    reject("A versão ativa não tem registro de publicação autorizado."));
  ensure(isAncestor(tag, selected), reject("O commit ativo diverge da ancestralidade da revisão solicitada."));
  return tag;
}

export function verifyUnchanged(start: Active, now: Active, selected: string) {
  const tag = now.version.annotations?.["workers/tag"];
  ensure(start.deployment.id === now.deployment.id && start.version.id === now.version.id &&
    start.version.annotations?.["workers/tag"] === tag &&
    start.deployment.annotations?.["workers/message"] === now.deployment.annotations?.["workers/message"],
  releaseMismatch(selected, now.version.id, tag, "A implantação mudou durante a preparação."));
}

export function checkVersion(version: Version) {
  const all = version.resources.bindings;
  const secrets = secretNames.filter((name) => !all.some((item) => item.name === name && item.type === "secret_text"));
  ensure(!secrets.length, "Segredos esperados ausentes nos metadados: " + secrets.join(", ") + ".");
  const variable = (name: string, text: string) => all.some((binding) => binding.name === name && binding.type === "plain_text" && binding.text === text);
  ensure(variable("FOODFLOW_ENVIRONMENT", "homologacao") && variable("MP_ENVIRONMENT", "sandbox") &&
    flags.every((flag) => variable(flag, "false")), "O sandbox ou uma das quatro flags diverge.");
  const provider = all.find((binding) => binding.name === "MEDIA_PROVIDER");
  ensure(!provider || provider.type === "plain_text" && provider.text === "cloudinary", "O provedor de mídia ativo diverge de Cloudinary.");
}

export function checkConfig(input: unknown) {
  const config = z.object({
    name: z.literal(worker), account_id: z.literal(account), main: z.literal("worker-entry.mjs"),
    assets: z.object({ directory: z.literal(".open-next/assets"), binding: z.literal("ASSETS") }),
    hyperdrive: z.tuple([z.object({ id: z.literal(hyperdrive), binding: z.literal("NEON_HYPERDRIVE") })]),
    vars: z.record(z.string(), z.string()), compatibility_flags: z.array(z.string()),
    workers_dev: z.literal(true), preview_urls: z.literal(false),
    routes: z.tuple([]).optional(), route: z.never().optional(), build: z.never().optional(), env: z.never().optional(),
  }).safeParse(input);
  ensure(config.success, "A configuração do Wrangler diverge do Worker de homologação aprovado.");
  const { vars, compatibility_flags: compatibility } = config.data;
  ensure(compatibility.includes("nodejs_compat") && vars.FOODFLOW_ENVIRONMENT === "homologacao" &&
    vars.FOODFLOW_REQUIRE_RESTRICTED_DB_ROLE === "true" && vars.APP_URL === origin && vars.NEXT_PUBLIC_APP_URL === origin &&
    vars.MP_ENVIRONMENT === "sandbox" && flags.every((flag) => vars[flag] === "false") &&
    (!vars.MEDIA_PROVIDER || vars.MEDIA_PROVIDER === "cloudinary") && !secretNames.some((name) => name in vars),
  "A configuração do Wrangler diverge do Worker de homologação aprovado.");
}
