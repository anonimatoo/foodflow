import { z } from "zod";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { parseDatabaseUrl, requireHomologationUrls } from "../src/lib/database-url";
import { requireRestrictedIdentity, requireRuntimePermissions } from "../src/lib/hyperdrive-role";
import { neonPool } from "../src/lib/neon-pool";
import { localMigrationHistory, matchesMigrationPrefix } from "./migration-history";
import { candidateHomologationHost, foodflowProjectId, inspectNeon, neonManagement } from "./neon-management";
import { missingRuntimeGrants, runtimeRole } from "./runtime-role-checks";

const branch = "br-shiny-thunder-bd95q170";
const database = "neondb";
const baseline = 24;

export async function releaseConnections(env: NodeJS.ProcessEnv) {
  if (!env.NEON_API_KEY) return { error: "NEON_API_KEY ausente na configuração protegida." } as const;
  const api = neonManagement(env.NEON_API_KEY);
  const metadata = await inspectNeon(api, foodflowProjectId);
  if (metadata.homologation?.id !== branch || !metadata.endpoints.some(({ host }) => host === candidateHomologationHost)) {
    return { error: "A API Neon não confirmou a branch e o endpoint de homologação esperados." } as const;
  }
  const pooledHost = candidateHomologationHost.replace(".", "-pooler.");
  if (env.NEON_PROJECT_ID && env.NEON_PROJECT_ID !== foodflowProjectId ||
      env.NEON_HOMOLOGATION_BRANCH_ID && env.NEON_HOMOLOGATION_BRANCH_ID !== branch ||
      env.NEON_HOMOLOGATION_HOST && env.NEON_HOMOLOGATION_HOST !== candidateHomologationHost) {
    return { error: "A configuração local aponta para um projeto, branch ou host diferente do esperado." } as const;
  }

  async function managedUri(role: string, pooled: boolean) {
    const search = new URLSearchParams({ branch_id: branch, database_name: database, role_name: role, pooled: String(pooled) });
    return z.object({ uri: z.string() }).parse(await api(`/projects/${foodflowProjectId}/connection_uri?${search}`)).uri;
  }

  const direct = env.DATABASE_MIGRATION_URL ?? await managedUri("neondb_owner", false);
  let pooled = env.DATABASE_URL;
  if (!pooled || parseDatabaseUrl(pooled).username !== runtimeRole) {
    if (env.FOODFLOW_RUNTIME_DB_PASSWORD) {
      const url = new URL(`postgresql://${pooledHost}/${database}`);
      url.username = runtimeRole;
      url.password = encodeURIComponent(env.FOODFLOW_RUNTIME_DB_PASSWORD);
      pooled = url.href;
    } else {
      pooled = await managedUri(runtimeRole, true);
    }
  }
  const urls = requireHomologationUrls(direct, pooled, candidateHomologationHost);
  if (new URL(urls.direct).pathname !== "/neondb" || new URL(urls.direct).username !== "neondb_owner" ||
      new URL(urls.pooled).username !== runtimeRole) {
    return { error: "As conexões não usam neondb e os papéis esperados." } as const;
  }
  return { urls } as const;
}

export function smartReleasePending(expected: Awaited<ReturnType<typeof localMigrationHistory>>,
  applied: { created_at: string | number | null; hash: string }[]) {
  if (expected.length !== baseline + 3 || applied.length < baseline || !matchesMigrationPrefix(expected, applied)) {
    return undefined;
  }
  return expected.length - applied.length;
}

export async function withReleaseDatabase<T>(urls: { direct: string; pooled: string }, work: (op: {
  pending: () => Promise<number | undefined>; migrate: () => Promise<void>; missing: () => Promise<string[]>;
}) => Promise<T>) {
  const options = { max: 1, connectionTimeoutMillis: 8000, query_timeout: 90_000 };
  const writer = neonPool(urls.direct, options);
  const runtime = neonPool(urls.pooled, options);
  writer.on("error", () => {});
  runtime.on("error", () => {});
  try {
    const admin = await writer.connect();
    try {
      await admin.query("set lock_timeout = '8s'");
      await admin.query("set statement_timeout = '60s'");
      const { rows: [lock] } = await admin.query<{ acquired: boolean }>(
        "select pg_try_advisory_lock(hashtextextended('foodflow:release:homologacao', 0)) as acquired");
      if (!lock?.acquired) return { busy: true } as const;
      const expected = await localMigrationHistory();
      const pending = async () => {
        const ledger = await admin.query<{ created_at: string; hash: string }>(
          "select created_at, hash from drizzle.__drizzle_migrations order by created_at, id");
        return smartReleasePending(expected, ledger.rows);
      };
      const client = await runtime.connect();
      try {
        await requireRestrictedIdentity(client);
        await requireRuntimePermissions(client);
        const result = await work({
          pending,
          migrate: () => migrate(drizzle(admin), { migrationsFolder: "./drizzle" }),
          missing: async () => {
            const missing = await missingRuntimeGrants(client, runtimeRole);
            const excess = await client.query<{ allowed: boolean }>(`select
              has_table_privilege(current_user, 'public.catalog_import_batches', 'DELETE') or
              has_table_privilege(current_user, 'public.products', 'DELETE') as allowed`);
            if (excess.rows[0]?.allowed !== false) missing.push("DELETE indevido no catálogo ou em lotes");
            return missing;
          },
        });
        return { result } as const;
      } finally { client.release(); }
    } finally {
      // Closing the session releases the server-side publication lock.
      admin.release(true);
    }
  } finally { await Promise.allSettled([writer.end(), runtime.end()]); }
}
