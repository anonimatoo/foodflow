import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import type { Pool } from "pg";
import { workerDatabaseConnection, workerContext } from "./db";
import { requireRestrictedIdentity, requireRuntimePermissions } from "./hyperdrive-role";
import { neonPool } from "./neon-pool";

import { type Stage, type Failure, probeFailure } from "./homologation-diagnostics";

export async function probeHyperdrive() {
  const completed: Stage[] = [];
  let stage: Stage = "contexto";
  let pool: Pool | undefined;
  let release: (() => void) | undefined;
  let failure: Failure | undefined;
  let cleanupFailure: Failure | undefined;
  let hyperdrive = false;
  let restrictedRole = false;
  let schemaReady = false;
  try {
    const context = workerContext();
    if (!context) throw { code: "CONTEXT_UNAVAILABLE" };
    completed.push(stage);

    stage = "binding";
    const connectionString = workerDatabaseConnection(context);
    hyperdrive = true;
    completed.push(stage);

    stage = "driver";
    pool = neonPool(connectionString, { max: 1, connectionTimeoutMillis: 8_000, idleTimeoutMillis: 0 }, true);
    pool.on("error", () => {});
    completed.push(stage);

    stage = "conexão";
    const client = await pool.connect();
    release = () => client.release(true);
    completed.push(stage);

    stage = "usuário";
    await requireRestrictedIdentity(client);
    restrictedRole = true;
    completed.push(stage);

    stage = "consulta";
    const db = drizzle(client);
    const proof = await db.execute<{ proof: number }>(sql`select 1 as proof`);
    if (proof.rows[0]?.proof !== 1) throw { code: "PROOF_FAILED" };
    completed.push(stage);

    stage = "schema";
    const tables = await db.execute<{ ready: boolean }>(sql`
      select to_regclass('public.tenants') is not null and to_regclass('public.order_payments') is not null
        and to_regclass('public.message_reservations') is not null as ready`);
    schemaReady = tables.rows[0]?.ready === true;
    if (!schemaReady) throw { code: "SCHEMA_INCOMPLETE" };
    completed.push(stage);

    stage = "permissões";
    await requireRuntimePermissions(client);
    completed.push(stage);
  } catch (error) {
    failure = probeFailure(stage, error);
  } finally {
    if (pool) {
      try {
        release?.();
        await pool.end();
        completed.push("encerramento");
      } catch (error) {
        const issue = probeFailure("encerramento", error);
        if (failure) cleanupFailure = issue;
        else failure = issue;
      }
    }
  }
  return { version: 1, hyperdrive, schemaReady, restrictedRole, completed, failure, cleanupFailure };
}
