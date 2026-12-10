import { getCloudflareContext } from "@opennextjs/cloudflare";
import { drizzle } from "drizzle-orm/node-postgres";
import { after } from "next/server";
import { databaseUrl, vercelHomologationDatabaseUrl } from "./database-url";
import { hyperdriveConnection, verifyHyperdriveRole } from "./hyperdrive-role";
import { probeFailure } from "./homologation-diagnostics";
import { neonPool } from "./neon-pool";
import * as schema from "./schema";

function connect(connectionString: string, worker = false, restricted = false) {
  const pool = neonPool(connectionString, { max: worker ? 2 : 5, connectionTimeoutMillis: 8_000, idleTimeoutMillis: worker ? 0 : 10_000,
    ...(restricted && { verify: verifyHyperdriveRole }) }, worker);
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
  const env = context.env as { NEON_HYPERDRIVE?: { connectionString?: string } };
  return hyperdriveConnection(env.NEON_HYPERDRIVE);
}

export function db() {
  const context = workerContext();
  if (context) {
    const registered = workerPools.get(context.ctx);
    if (registered) return registered;
    const env = context.env as { FOODFLOW_REQUIRE_RESTRICTED_DB_ROLE?: string };
    const workerDb = connect(workerDatabaseConnection(context), true, env.FOODFLOW_REQUIRE_RESTRICTED_DB_ROLE === "true");
    workerPools.set(context.ctx, workerDb);
    // Register cleanup with Next's request lifecycle to avoid cross-request sockets on Workers.
    after(async () => {
      const started = performance.now();
      try {
        await workerDb.$client.end();
      } catch (error) {
        const failure = probeFailure("encerramento", error);
        console.error(JSON.stringify({ event: "foodflow.pool_cleanup", durationMs: Math.round(performance.now() - started), failure }));
      }
    });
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
