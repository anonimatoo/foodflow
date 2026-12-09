import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { requireHomologationUrls } from "../src/lib/database-url";
import { neonPool } from "../src/lib/neon-pool";
import { candidateHomologationHost, foodflowProjectId, inspectNeon, neonManagement } from "./neon-management";

const role = "foodflow_homolog_runtime";
const branch = "br-shiny-thunder-bd95q170";
const env = process.env;

async function run() {
  if (!env.NEON_API_KEY || !/^[a-fA-F0-9]{64}$/.test(env.FOODFLOW_RUNTIME_DB_PASSWORD ?? "")) {
    throw new Error("Configure NEON_API_KEY e FOODFLOW_RUNTIME_DB_PASSWORD no terminal autorizado.");
  }
  const metadata = await inspectNeon(neonManagement(env.NEON_API_KEY), foodflowProjectId);
  if (metadata.homologation?.id !== branch || !metadata.endpoints.some(({ host }) => host === candidateHomologationHost)) {
    throw new Error("A API Neon não confirmou a branch e o endpoint de homologação.");
  }
  const { direct } = requireHomologationUrls(env.DATABASE_MIGRATION_URL, env.DATABASE_URL, candidateHomologationHost);
  if (new URL(direct).pathname !== "/neondb") throw new Error("Banco fora do escopo de homologação.");
  const pool = neonPool(direct, { max: 1, connectionTimeoutMillis: 8_000 });
  const client = await pool.connect().catch(async (error) => { await pool.end(); throw error; });
  try {
    await client.query("begin");
    const { rows } = await client.query<{ exists: boolean }>("select exists(select from pg_roles where rolname = $1)", [role]);
    if (rows[0].exists) throw new Error("O papel de runtime já existe. Confira seus privilégios e preserve a senha atual.");
    const salt = randomBytes(16);
    const salted = pbkdf2Sync(env.FOODFLOW_RUNTIME_DB_PASSWORD!, salt, 4096, 32, "sha256");
    const clientKey = createHmac("sha256", salted).update("Client Key").digest();
    const stored = createHash("sha256").update(clientKey).digest("base64");
    const server = createHmac("sha256", salted).update("Server Key").digest("base64");
    const verifier = `SCRAM-SHA-256$4096:${salt.toString("base64")}$${stored}:${server}`;
    await client.query(`create role ${role} login nosuperuser nocreatedb nocreaterole noinherit noreplication nobypassrls password '${verifier}'`);
    await client.query(await readFile("scripts/homologation-runtime-grants.sql", "utf8"));

    const restricted = new URL(direct);
    restricted.username = role;
    restricted.password = env.FOODFLOW_RUNTIME_DB_PASSWORD!;
    await client.query("commit");
    const appPool = neonPool(restricted.href, { max: 1, connectionTimeoutMillis: 8_000 });
    try {
      await appPool.query("select 1 from public.tenants limit 1");
      const check = await appPool.query<{ safe: boolean }>(`select current_user = $1 and not rolsuper and not rolcreatedb
        and not rolcreaterole and not rolbypassrls and not has_schema_privilege(current_user, 'public', 'CREATE')
        and has_table_privilege(current_user, 'public.order_payments', 'INSERT')
        and has_table_privilege(current_user, 'public.order_payments', 'UPDATE') as safe
        from pg_roles where rolname = current_user`, [role]);
      if (!check.rows[0]?.safe) throw new Error("O papel criado não passou na verificação de privilégios.");
    } finally { await appPool.end(); }
    console.log("Papel de runtime restrito criado e autenticado com TLS e channel binding.");
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

try { await run(); } catch (error) {
  const message = error instanceof Error ? error.message : "";
  console.error(/^(Configure NEON_API_KEY|A API Neon não confirmou|Banco fora do escopo|O papel de runtime já existe|O papel criado não passou)/.test(message)
    ? message : "Falha ao preparar ou verificar o papel. Confira o estado no Neon e preserve o Hyperdrive atual.");
  process.exitCode = 1;
}
