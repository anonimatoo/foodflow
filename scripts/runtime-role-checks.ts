import { readFile } from "node:fs/promises";
import type { PoolClient } from "pg";

export const runtimeRole = "foodflow_homolog_runtime";

export async function runtimeGrants() {
  return readFile(new URL("./homologation-runtime-grants.sql", import.meta.url), "utf8");
}

const requirements = /GRANT (SELECT, INSERT|UPDATE|DELETE) ON\s+([\s\w.,]+?)\s+TO foodflow_homolog_runtime;/g;

export async function missingRuntimeGrants(client: PoolClient, role: string, grantOption = false) {
  const sql = await runtimeGrants();
  const tables: string[] = [];
  const privileges: string[] = [];
  for (const [, rights, names] of sql.matchAll(requirements)) {
    for (const name of names.split(",").map((value) => value.trim())) {
      for (const right of rights.split(", ")) {
        tables.push(name);
        privileges.push(grantOption ? right + " WITH GRANT OPTION" : right);
      }
    }
  }
  if (!tables.length) throw new Error("Lista de privilégios vazia.");
  const result = await client.query<{ name: string; privilege: string }>(`
    select name, privilege
    from unnest($2::text[], $3::text[]) as expected(name, privilege)
    where to_regclass(name) is null or not has_table_privilege($1, to_regclass(name), privilege)
    order by name, privilege`, [role, tables, privileges]);
  const base = await client.query<{ connect: boolean; usage: boolean }>(`
    select has_database_privilege($1, current_database(), $2) as connect,
      has_schema_privilege($1, 'public', $3) as usage`,
  [role, grantOption ? "CONNECT WITH GRANT OPTION" : "CONNECT", grantOption ? "USAGE WITH GRANT OPTION" : "USAGE"]);
  const missing = result.rows.map(({ name, privilege }) => `${name}: ${privilege}`);
  if (!base.rows[0].connect) missing.push("banco: CONNECT");
  if (!base.rows[0].usage) missing.push("schema public: USAGE");
  return missing;
}

export async function inspectRuntimeRole(client: PoolClient) {
  const { rows: [role] } = await client.query<{
    login: boolean; powerful: boolean; member: boolean; expired: boolean; ddl: boolean;
  }>(`select rolcanlogin as login,
      (rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls) as powerful,
      exists(select from pg_auth_members where member = r.oid) as member,
      coalesce(rolvaliduntil <= now(), false) as expired,
      (has_schema_privilege(rolname, 'public', 'CREATE')
        or has_database_privilege(rolname, current_database(), 'CREATE')) as ddl
    from pg_roles r where rolname = $1`, [runtimeRole]);
  if (!role) return { exists: false } as const;
  const missing = await missingRuntimeGrants(client, runtimeRole);
  return { exists: true, ...role, missing, ready: role.login && !role.powerful && !role.member &&
    !role.expired && !role.ddl && !missing.length } as const;
}

export async function createRuntimeRole(client: PoolClient, password: string) {
  // CREATE ROLE does not accept a bind parameter. Strict hex validation makes this literal safe.
  if (!/^[0-9a-f]{64}$/i.test(password)) throw new Error("Formato de senha incompatível.");
  await client.query("set local password_encryption = 'scram-sha-256'");
  // Neon needs the original password to synchronize the role with its control plane.
  await client.query(`create role ${runtimeRole} login password '${password}'`);
}
