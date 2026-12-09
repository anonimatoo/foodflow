import { getCloudflareContext } from "@opennextjs/cloudflare";
import { drizzle } from "drizzle-orm/node-postgres";
import { after } from "next/server";
import { databaseUrl, vercelHomologationDatabaseUrl } from "./database-url";
import { neonPool } from "./neon-pool";
import * as schema from "./schema";

function connect(connectionString: string, worker = false) {
  const pool = neonPool(connectionString, { max: worker ? 2 : 5, connectionTimeoutMillis: 8_000, idleTimeoutMillis: worker ? 0 : 10_000 }, worker);
  pool.on("error", (error) => {
    // Workerd may terminate a request's idle socket when its I/O context ends.
    if (worker && error.message === "Connection terminated unexpectedly") return;
    console.error("Conexão PostgreSQL ociosa encerrada.");
  });
  return drizzle(pool, { schema, casing: "snake_case" });
}

let database: ReturnType<typeof connect> | undefined;
const workerPools = new WeakMap<object, ReturnType<typeof connect>>();

export function workerContext() {
  if (process.env.VERCEL === "1") return;
  try { return getCloudflareContext(); } catch { return undefined; }
}

export function workerDatabaseConnection(context: NonNullable<ReturnType<typeof workerContext>>) {
  const env = context.env as { NEON_HYPERDRIVE?: { connectionString?: string }; FOODFLOW_REQUIRE_RESTRICTED_DB_ROLE?: string };
  if (!env.NEON_HYPERDRIVE) throw Object.assign(new Error("Binding Hyperdrive ausente."), { code: "BINDING_MISSING" });
  const connectionString = env.NEON_HYPERDRIVE.connectionString;
  let url: URL;
  try { url = new URL(connectionString ?? ""); }
  catch { throw Object.assign(new Error("Configuração Hyperdrive inválida."), { code: "BINDING_INVALID" }); }
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname) {
    throw Object.assign(new Error("Configuração Hyperdrive inválida."), { code: "BINDING_INVALID" });
  }
  if (env.FOODFLOW_REQUIRE_RESTRICTED_DB_ROLE === "true" && url.username !== "foodflow_homolog_runtime") {
    throw Object.assign(new Error("Vincule o Hyperdrive ao papel restrito."), { code: "ROLE_MISMATCH" });
  }
  return connectionString!;
}

export function db() {
  const context = workerContext();
  if (context) {
    const registered = workerPools.get(context.ctx);
    if (registered) return registered;
    const workerDb = connect(workerDatabaseConnection(context), true);
    workerPools.set(context.ctx, workerDb);
    // Register cleanup with Next's request lifecycle to avoid cross-request sockets on Workers.
    after(async () => { await workerDb.$client.end(); });
    return workerDb;
  }
  if (!database) {
    if (process.env.VERCEL === "1" && process.env.FOODFLOW_ENVIRONMENT !== "homologacao") {
      throw new Error("O runtime Vercel está habilitado somente para homologação.");
    }
    const url = process.env.VERCEL === "1"
      ? vercelHomologationDatabaseUrl(process.env.DATABASE_URL, process.env.NEON_HOMOLOGATION_HOST)
      : databaseUrl(process.env.DATABASE_URL);
    database = connect(url);
  }
  return database;
}
