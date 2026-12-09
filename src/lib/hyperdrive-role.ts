import type { PoolClient, PoolConfig } from "pg";

export function hyperdriveConnection(binding: { connectionString?: string } | undefined) {
  if (!binding) throw Object.assign(new Error("Binding Hyperdrive ausente."), { code: "BINDING_MISSING" });
  const connectionString = binding.connectionString;
  let url: URL;
  try {
    url = new URL(connectionString ?? "");
    if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname) throw new Error();
  } catch {
    throw Object.assign(new Error("Configuração Hyperdrive inválida."), { code: "BINDING_INVALID" });
  }
  return connectionString!;
}

export async function requireRestrictedIdentity(client: PoolClient) {
  const { rows: [result] } = await client.query<{ identity: boolean; restricted: boolean }>(`
    select current_user = 'foodflow_homolog_runtime'
      and session_user = 'foodflow_homolog_runtime' as identity,
      r.rolcanlogin and not (r.rolsuper or r.rolcreatedb or r.rolcreaterole or r.rolreplication or r.rolbypassrls)
      and not exists(select from pg_auth_members where member = r.oid)
      and not has_schema_privilege(current_user, 'public', 'CREATE')
      and not has_database_privilege(current_user, current_database(), 'CREATE') as restricted
    from pg_roles r where rolname = current_user`);
  if (result?.identity !== true) throw Object.assign(new Error("Identidade PostgreSQL incompatível."), { code: "ROLE_MISMATCH" });
  if (result.restricted !== true) throw Object.assign(new Error("Papel PostgreSQL com privilégios excessivos."), { code: "ROLE_PRIVILEGES_EXCESSIVE" });
}

export async function requireRuntimePermissions(client: PoolClient) {
  const { rows: [result] } = await client.query<{ ready: boolean }>(`
    select has_schema_privilege(current_user, 'public', 'USAGE')
      and has_table_privilege(current_user, to_regclass('public.tenants'), 'SELECT')
      and has_table_privilege(current_user, to_regclass('public.order_payments'), 'SELECT')
      and has_table_privilege(current_user, to_regclass('public.order_payments'), 'INSERT')
      and has_table_privilege(current_user, to_regclass('public.order_payments'), 'UPDATE')
      and has_table_privilege(current_user, to_regclass('public.message_reservations'), 'SELECT')
      and not has_table_privilege(current_user, to_regclass('public.financial_audit'), 'UPDATE')
      and not has_table_privilege(current_user, to_regclass('public.financial_audit'), 'DELETE') as ready`);
  if (result?.ready !== true) throw Object.assign(new Error("Permissões PostgreSQL incompatíveis."), { code: "PERMISSIONS_MISSING" });
}

export const verifyHyperdriveRole: NonNullable<PoolConfig["verify"]> = (client, done) => {
  void (async () => {
    await requireRestrictedIdentity(client);
    await requireRuntimePermissions(client);
  })().then(() => done(), done);
};
