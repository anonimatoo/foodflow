import { databaseUrl, neonEndpointId, neonProductionEndpointId, parseDatabaseUrl, requireHomologationUrls } from "../src/lib/database-url";
import { httpsAppOrigin, mercadoPagoEndpoints } from "../src/lib/app-origin";
import { neonPool } from "../src/lib/neon-pool";
import { foodflowProjectId, inspectNeon, neonManagement, productionBranchId } from "./neon-management";

const env = process.env;
type Status = "ausente" | "formato válido" | "formato inválido" | "autenticado" | "autenticação recusada" |
  "permissão insuficiente" | "serviço indisponível" | "configuração incompatível" | "produção bloqueada" | "não exigido";
type Validator = (value: string) => boolean;
const opaque = (value: string) => /^\S{16,}$/.test(value);
const hexKey = (value: string) => /^[a-f0-9]{64}$/i.test(value);
const endpoint = (value: string) => /^ep-[a-z0-9.-]+\.neon\.tech$/.test(value) && !value.split(".")[0].endsWith("-pooler");
const url = (purpose: "app" | "migration") => (value: string) => {
  const validated = new URL(databaseUrl(value, purpose));
  return validated.hostname.endsWith(".neon.tech");
};

const checks: Record<string, Validator> = {
  FOODFLOW_ENVIRONMENT: (value) => value === "homologacao",
  CLOUDFLARE_ACCOUNT_ID: (value) => value === "a51c79c36c1c24fcad2ec5ab3036bd3d",
  CLOUDFLARE_API_TOKEN: opaque,
  NEON_API_KEY: opaque,
  NEON_PROJECT_ID: (value) => value === foodflowProjectId,
  NEON_HOMOLOGATION_HOST: endpoint,
  DATABASE_URL: url("app"),
  DATABASE_MIGRATION_URL: url("migration"),
  MP_ENVIRONMENT: (value) => value === "sandbox",
  MP_CLIENT_ID: (value) => value === "6235363148537746",
  MP_TEST_PUBLIC_KEY: (value) => /^TEST-[a-f0-9-]+$/i.test(value),
  MP_TEST_ACCESS_TOKEN: (value) => value.startsWith("TEST-") && opaque(value),
  MP_CLIENT_SECRET: opaque,
  MP_WEBHOOK_SECRET: hexKey,
  TOKEN_ENCRYPTION_KEY: hexKey,
  APP_URL: (value) => Boolean(httpsAppOrigin(value)),
  NEXT_PUBLIC_APP_URL: (value) => Boolean(httpsAppOrigin(value) && httpsAppOrigin(value) === httpsAppOrigin(env.APP_URL)),
  MP_REDIRECT_URI: () => Boolean(mercadoPagoEndpoints(env)),
  MP_WEBHOOK_URL: () => Boolean(mercadoPagoEndpoints(env)),
};

function production(name: string, raw: string) {
  try {
    const host = name === "NEON_HOMOLOGATION_HOST" ? raw
      : ["DATABASE_URL", "DATABASE_MIGRATION_URL"].includes(name) ? parseDatabaseUrl(raw).hostname : "";
    return neonEndpointId(host.toLowerCase()) === neonProductionEndpointId;
  } catch { return false; }
}

const results = new Map<string, Status[]>();
for (const [name, check] of Object.entries(checks)) {
  const value = env[name];
  const statuses: Status[] = [];
  results.set(name, statuses);
  if (!value) statuses.push("ausente");
  else if (production(name, value)) statuses.push("produção bloqueada");
  else {
    try { statuses.push(check(value) ? "formato válido" : "formato inválido"); }
    catch { statuses.push("formato inválido"); }
  }
}
if (env.NEON_HOMOLOGATION_BRANCH_ID) results.set("NEON_HOMOLOGATION_BRANCH_ID",
  [env.NEON_HOMOLOGATION_BRANCH_ID === productionBranchId ? "produção bloqueada" : "formato válido"]);
results.set("AUTH_SECRET", ["não exigido"]);
for (const name of ["MP_PRODUCTION_PUBLIC_KEY", "MP_PRODUCTION_ACCESS_TOKEN"]) {
  results.set(name, [env[name] ? "produção bloqueada" : "ausente"]);
}

const valid = (...names: string[]) => names.every((name) => results.get(name)?.[0] === "formato válido");
const add = (name: string, state: Status) => results.get(name)?.push(state);
function httpStatus(status: number): Status {
  return status === 401 ? "autenticação recusada" : status === 403 ? "permissão insuficiente" : "serviço indisponível";
}
async function cloudflare() {
  const name = "CLOUDFLARE_API_TOKEN";
  if (!valid(name, "CLOUDFLARE_ACCOUNT_ID")) return;
  const base = `accounts/${env.CLOUDFLARE_ACCOUNT_ID}`;
  async function get(path: string) {
    const response = await fetch(new URL(path, "https://api.cloudflare.com/client/v4/"), {
      headers: { Authorization: `Bearer ${env[name]}` }, redirect: "error", signal: AbortSignal.timeout(8_000),
    });
    const body = response.ok ? await response.json() as { success?: boolean; result?: { status?: string } } : undefined;
    return { status: response.status, body };
  }
  try {
    const scoped = await get(`${base}/tokens/verify`);
    const verified = scoped.body?.result?.status === "active" ? scoped : await get("user/tokens/verify");
    add(name, verified.body?.result?.status === "active" ? "autenticado" : httpStatus(verified.status));
    const read = await Promise.all([get(base), get(`${base}/workers/scripts`), get(`${base}/hyperdrive/configs`)]);
    for (const [index, probe] of read.entries()) {
      results.set(["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN (Workers)", "CLOUDFLARE_API_TOKEN (Hyperdrive)"][index],
        [...(index === 0 ? results.get("CLOUDFLARE_ACCOUNT_ID")! : []), probe.body?.success ? "autenticado" : httpStatus(probe.status)]);
    }
  } catch { add(name, "serviço indisponível"); }
}

async function neon() {
  const names = ["NEON_HOMOLOGATION_HOST", "DATABASE_MIGRATION_URL", "DATABASE_URL"] as const;
  if (!valid("NEON_API_KEY")) return;
  try {
    const metadata = await inspectNeon(neonManagement(env.NEON_API_KEY!), env.NEON_PROJECT_ID ?? foodflowProjectId);
    add("NEON_API_KEY", "autenticado");
    if (env.NEON_HOMOLOGATION_BRANCH_ID && metadata.homologation?.id !== env.NEON_HOMOLOGATION_BRANCH_ID) {
      add("NEON_HOMOLOGATION_BRANCH_ID", "configuração incompatível");
      return;
    }
    if (!valid(...names)) return;
    if (!metadata.endpoints.some(({ host }) => host === env.NEON_HOMOLOGATION_HOST)) {
      add(names[0], "configuração incompatível");
      return;
    }
    let urls;
    try { urls = requireHomologationUrls(env.DATABASE_MIGRATION_URL, env.DATABASE_URL, env.NEON_HOMOLOGATION_HOST!); }
    catch { for (const name of names) add(name, "configuração incompatível"); return; }
    const entries = [[names[1], urls.direct], [names[2], urls.pooled]];
    await Promise.all(entries.map(async ([name, connection]) => {
      const pool = neonPool(connection, { max: 1, connectionTimeoutMillis: 8_000 });
      pool.on("error", () => {});
      try {
        const query = await pool.query("select current_database() as db, current_user as role");
        const row = query.rows[0];
        add(name, row?.db === "neondb" && row?.role === "neondb_owner" ? "autenticado" : "configuração incompatível");
      } catch (error) {
        const code = (error as { code?: string }).code;
        add(name, code === "28P01" ? "autenticação recusada" : code === "42501" ? "permissão insuficiente" : "serviço indisponível");
      } finally { await pool.end(); }
    }));
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    add("NEON_API_KEY", message.includes("HTTP 403") ? "permissão insuficiente"
      : message.includes("HTTP 401") ? "autenticação recusada"
      : message.startsWith("Neon API") ? "serviço indisponível" : "configuração incompatível");
  }
}

async function mercadoPago() {
  const name = "MP_TEST_ACCESS_TOKEN";
  if (!valid(name, "MP_ENVIRONMENT")) return;
  try {
    const response = await fetch("https://api.mercadopago.com/users/me", {
      headers: { Authorization: `Bearer ${env[name]}` }, redirect: "error", signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) { add(name, httpStatus(response.status)); return; }
    const account = await response.json() as { id?: number };
    add(name, account.id === 1405341823 ? "autenticado" : "configuração incompatível");
  } catch { add(name, "serviço indisponível"); }
}

if (process.argv.includes("--remote")) await Promise.all([cloudflare(), neon(), mercadoPago()]);
for (const [variable, statuses] of results) console.log(`${variable}\t${statuses.join(", ")}`);
if ([...results].some(([name, statuses]) => statuses.some((status) =>
  !["formato válido", "autenticado", "não exigido"].includes(status) &&
  !(status === "ausente" && name.startsWith("MP_PRODUCTION_"))))) process.exitCode = 1;
