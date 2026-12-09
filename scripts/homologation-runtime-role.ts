import { requireHomologationUrls } from "../src/lib/database-url";
import { neonPool } from "../src/lib/neon-pool";
import { candidateHomologationHost, foodflowProjectId, inspectNeon, neonManagement } from "./neon-management";
import { createRuntimeRole, inspectRuntimeRole, missingRuntimeGrants, runtimeGrants, runtimeRole } from "./runtime-role-checks";

const branch = "br-shiny-thunder-bd95q170";
const env = process.env;
const diagnostic = process.argv.includes("--check");
let stage = "configuração";
let writeStarted = false;
let committed = false;

function safeCode(error: unknown) {
  const code = (error as { code?: string })?.code;
  if (code && /^[A-Z0-9_]{5,20}$/.test(code)) return code;
  if (error instanceof Error) {
    if (error.message === "Neon não negociou SCRAM-SHA-256-PLUS.") return "SCRAM_PLUS_AUSENTE";
    const providerStatus = /^Neon API retornou HTTP (\d{3})\.$/.exec(error.message)?.[1];
    if (providerStatus) return `HTTP_${providerStatus}`;
  }
  return undefined;
}

async function run() {
  const password = env.FOODFLOW_RUNTIME_DB_PASSWORD;
  if (!env.NEON_API_KEY) throw new Error("NEON_API_KEY ausente.");

  stage = "identidade da branch";
  const metadata = await inspectNeon(neonManagement(env.NEON_API_KEY), foodflowProjectId);
  if (metadata.homologation?.id !== branch || !metadata.endpoints.some(({ host }) => host === candidateHomologationHost)) {
    throw new Error("A API Neon não confirmou a branch e o endpoint.");
  }
  const { direct } = requireHomologationUrls(env.DATABASE_MIGRATION_URL, env.DATABASE_URL, candidateHomologationHost);
  if (new URL(direct).pathname !== "/neondb") throw new Error("Banco fora do escopo.");

  stage = "autenticação administrativa";
  const pool = neonPool(direct, { max: 1, connectionTimeoutMillis: 8_000 });
  try {
    const client = await pool.connect();
    try {
      stage = "privilégios do executor";
      await client.query(diagnostic ? "begin read only" : "begin");
      try {
        const { rows: [admin] } = await client.query<{ name: string; createRole: boolean; superuser: boolean }>(`
          select current_user as name, rolcreaterole as "createRole", rolsuper as superuser from pg_roles where rolname = current_user`);
        const missing = await missingRuntimeGrants(client, admin.name, true);
        console.log(JSON.stringify({ executor: { createRole: admin.createRole, superuser: admin.superuser, grantedMissing: missing } }));

        stage = "inspeção do papel";
        let role = await inspectRuntimeRole(client);
        if (!role.exists && !diagnostic) {
          if (!password || !/^[a-fA-F0-9]{64}$/.test(password)) {
            console.error("Para criar o papel, configure FOODFLOW_RUNTIME_DB_PASSWORD com 64 caracteres hexadecimais.");
            process.exitCode = 1;
            return;
          }
          if ((!admin.createRole && !admin.superuser) || missing.length) {
            console.error("O executor não pode criar o papel e aplicar todos os privilégios.");
            process.exitCode = 1;
            return;
          }
          stage = "CREATE ROLE";
          writeStarted = true;
          await createRuntimeRole(client, password);
          stage = "GRANT";
          await client.query(await runtimeGrants());
          stage = "verificação dos privilégios antes do COMMIT";
          role = await inspectRuntimeRole(client);
          if (!role.exists || !role.ready) {
            console.log(JSON.stringify({ papel: role }));
            throw new Error("Privilégios insuficientes ou excessivos.");
          }
          stage = "commit";
          await client.query("commit");
          committed = true;
        }
        console.log(JSON.stringify({ papel: role }));
        if (!role.exists) { process.exitCode = 1; return; }
        if (!role.ready) process.exitCode = 1;
      } finally {
        if (!committed) await client.query("rollback").catch(() => {});
      }
    } finally { client.release(); }
  } finally { await pool.end(); }

  stage = "autenticação do papel de runtime";
  if (!password) {
    console.log("Autenticação do runtime: não executada, FOODFLOW_RUNTIME_DB_PASSWORD ausente.");
    process.exitCode = 1;
    return;
  }
  const restricted = new URL(direct);
  restricted.username = runtimeRole;
  restricted.password = password;
  const app = neonPool(restricted.href, { max: 1, connectionTimeoutMillis: 8_000 });
  try {
    const result = await app.query<{ role_ok: boolean }>("select current_user = $1 as role_ok", [runtimeRole]);
    if (!result.rows[0]?.role_ok) throw new Error("Identidade de runtime incompatível.");
    console.log("Autenticação do runtime: aprovada com TLS e SCRAM-SHA-256-PLUS.");
    stage = "leitura como runtime";
    await app.query("select 1 from public.tenants limit 1");
    console.log("Leitura de tenants: aprovada.");
  } finally { await app.end(); }
}

try { await run(); } catch (error) {
  const code = safeCode(error);
  console.error(`Falha na etapa ${stage}${code ? ` (${code})` : ""}.`);
  if (stage === "configuração") console.error("Confira NEON_API_KEY e, para criar o papel, FOODFLOW_RUNTIME_DB_PASSWORD.");
  if (committed) console.error("O COMMIT foi confirmado. O papel permanece criado e a senha não será redefinida.");
  else if (writeStarted) console.error("O COMMIT não foi confirmado. Execute db:runtime-role:check antes de tentar novamente.");
  process.exitCode = 1;
}
