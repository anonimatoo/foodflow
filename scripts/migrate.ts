import { localMigrationHistory, matchesMigrationPrefix } from "./migration-history";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { databaseUrl, isLocalDatabase, parseDatabaseUrl, requireHomologationUrls } from "../src/lib/database-url";
import { neonPool } from "../src/lib/neon-pool";
import { foodflowProjectId, inspectNeon, neonManagement } from "./neon-management";

const connectOnly = process.argv.includes("--connect-only");
const verifyOnly = connectOnly || process.argv.includes("--check");
const requiredTables = ["tenants", "users", "memberships", "products", "orders", "order_items", "order_payments",
  "payment_integrations", "payment_oauth_states", "sessions", "login_limits", "order_sequences", "menu_categories", "catalog_import_batches",
  "tenant_settings", "menu_assets", "message_budgets", "message_reservations",
  "billing_accounts", "billing_plans", "checkout_coupons", "coupon_redemptions", "financial_audit", "meta_conversations", "pricing_recommendations", "platform_operating_costs", "print_devices", "print_jobs", "ingredients", "ingredient_movements", "recipes", "recipe_ingredients", "order_ingredient_usage"];

async function run() {
  const direct = databaseUrl(process.env.DATABASE_MIGRATION_URL, "migration");
  if (isLocalDatabase(new URL(direct).hostname)) {
    if (verifyOnly) throw new Error("A verificação remota precisa da branch Neon homologacao.");
    const pool = neonPool(direct, { max: 1, connectionTimeoutMillis: 8_000 });
    pool.on("error", () => {});
    try { await migrate(drizzle(pool), { migrationsFolder: "./drizzle" }); } finally { await pool.end(); }
    console.log("Migrações aplicadas no PostgreSQL local.");
    return;
  }

  if (!verifyOnly && !process.env.NEON_API_KEY) {
    throw new Error("Configure NEON_API_KEY para confirmar a branch homologacao antes de aplicar migrações remotas.");
  }
  let expectedHost = process.env.NEON_HOMOLOGATION_HOST ?? "";
  if (process.env.NEON_API_KEY) {
    const metadata = await inspectNeon(neonManagement(process.env.NEON_API_KEY), process.env.NEON_PROJECT_ID ?? foodflowProjectId);
    if (process.env.NEON_HOMOLOGATION_BRANCH_ID && metadata.homologation?.id !== process.env.NEON_HOMOLOGATION_BRANCH_ID) {
      throw new Error("A API Neon retornou uma branch diferente de NEON_HOMOLOGATION_BRANCH_ID.");
    }
    const selected = metadata.endpoints.find((item) => item.host === parseDatabaseUrl(direct).hostname);
    if (!selected) throw new Error("A API Neon não confirmou o endpoint direto na branch homologacao.");
    if (expectedHost && expectedHost !== selected.host) throw new Error("O host de homologação diverge da API Neon.");
    expectedHost = selected.host;
  }
  const connection = requireHomologationUrls(direct, process.env.DATABASE_URL, expectedHost);
  const directPool = neonPool(connection.direct, { max: 1, connectionTimeoutMillis: 8_000 });
  const pooled = neonPool(connection.pooled, { max: 1, connectionTimeoutMillis: 8_000 });
  directPool.on("error", () => {});
  pooled.on("error", () => {});
  try {
    const [writer, application] = await Promise.all([directPool.query("select current_database() as database, current_user as role"),
      pooled.query("select current_database() as database, current_user as role")]);
    if (writer.rows[0]?.database !== application.rows[0]?.database) throw new Error("As duas conexões apontam para bancos distintos.");
    console.log("Conexões direta e pooled verificadas com TLS e SCRAM-SHA-256-PLUS.");
    const expected = await localMigrationHistory();
    const [history] = (await directPool.query<{ ledger: string | null; existing: boolean }>(
      "select to_regclass('drizzle.__drizzle_migrations') as ledger, exists(select 1 from pg_tables where schemaname = 'public' and tablename = any($1::text[])) as existing",
      [requiredTables])).rows;
    const applied = history?.ledger
      ? (await directPool.query<{ created_at: string; hash: string }>("select created_at, hash from drizzle.__drizzle_migrations order by created_at, id")).rows
      : [];
    if (!matchesMigrationPrefix(expected, applied) || (!applied.length && history?.existing)) {
      throw new Error("A tabela de migrações diverge do histórico versionado. A reconciliação precisa ser validada antes de aplicar mudanças.");
    }
    console.log(`Histórico verificado. Migrações aplicadas: ${applied.length}. Pendentes: ${expected.length - applied.length}.`);
    if (connectOnly) return;
    if (!verifyOnly) {
      await migrate(drizzle(directPool), { migrationsFolder: "./drizzle" });
      console.log("Migrações executadas na branch homologacao.");
    }
    const result = await pooled.query<{ missing: number }>(
      "select count(*)::integer as missing from unnest($1::text[]) name where to_regclass('public.' || name) is null or not has_table_privilege(to_regclass('public.' || name), 'SELECT')", [requiredTables]);
    if (result.rows[0].missing) throw new Error("O papel da aplicação não tem leitura em todas as tabelas essenciais. Confirme migrações e permissões.");
    const migrations = (await directPool.query<{ created_at: string; hash: string }>(
      "select created_at, hash from drizzle.__drizzle_migrations order by created_at, id")).rows;
    if (migrations.length !== expected.length || !matchesMigrationPrefix(expected, migrations)) {
      throw new Error("A tabela de migrações não corresponde ao journal versionado.");
    }
    const access = await pooled.query<{ denied: number }>(
      "select count(*)::integer as denied from unnest($1::text[], $2::text[]) as requirements(name, privilege) where not has_table_privilege(to_regclass('public.' || name), privilege)",
      [["orders", "orders", "order_items", "order_payments", "order_payments", "message_reservations"],
        ["INSERT", "UPDATE", "INSERT", "INSERT", "UPDATE", "INSERT"]]);
    if (access.rows[0].denied) throw new Error("O papel do aplicativo precisa das permissões de escrita do fluxo de pedidos.");
    console.log(`Estrutura e permissões verificadas em ${requiredTables.length} tabelas essenciais.`);
  } finally {
    await Promise.allSettled([directPool.end(), pooled.end()]);
  }
}

try { await run(); } catch (error) {
  // Driver and provider errors can include connection details. Keep the output to approved diagnostics.
  const detail = error instanceof Error && /^(Configure|A URL|Use |O endpoint|Migração na|A verificação|As URLs|As duas|A API|A tabela|O host|O papel|Neon não)/.test(error.message)
    ? error.message : "Falha de conexão, permissões ou migração. Verifique os segredos e o painel da homologação.";
  console.error(detail);
  process.exitCode = 1;
}
