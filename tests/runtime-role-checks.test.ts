import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import { expect, it } from "vitest";
import { createRuntimeRole, inspectRuntimeRole, missingRuntimeGrants, runtimeGrants, runtimeRole } from "../scripts/runtime-role-checks";
import { requireScramBinding } from "../src/lib/neon-pool";
import { testPostgres } from "./postgres";

it("cria login como CREATEROLE sem superusuário e autentica o SCRAM gerado pelo PostgreSQL com channel binding", async () => {
  const pg = await testPostgres({ tls: true });
  const admin = new Pool({ connectionString: pg.url });
  const password = randomBytes(32).toString("hex");
  const url = new URL(pg.url);
  url.username = runtimeRole;
  url.password = password;
  const app = new Pool({ ...requireScramBinding, connectionString: url.href,
    ssl: { ca: pg.certificate, rejectUnauthorized: true } });
  try {
    const client = await admin.connect();
    try {
      await client.query("begin");
      expect(await inspectRuntimeRole(client)).toEqual({ exists: false });
      await client.query("create role local_provisioner createrole; set local role local_provisioner");
      await createRuntimeRole(client, password);
      await client.query("reset role");
      expect(await inspectRuntimeRole(client)).toMatchObject({ exists: true, ready: false, login: true, powerful: false });
      await client.query((await runtimeGrants()).replace("ON DATABASE neondb", "ON DATABASE postgres"));
      expect(await missingRuntimeGrants(client, runtimeRole)).toEqual([]);
      expect(await inspectRuntimeRole(client)).toMatchObject({ exists: true, ready: true });
      await client.query("commit");
      expect((await app.query("select current_user as role")).rows[0].role).toBe(runtimeRole);
      await expect(app.query("create table public.forbidden_ddl (id int)")).rejects.toMatchObject({ code: "42501" });
      await client.query("begin read only");
      expect(await inspectRuntimeRole(client)).toMatchObject({ exists: true, ready: true });
      await client.query("rollback");
    } finally { client.release(); }
  } finally {
    await Promise.all([app.end(), admin.end()]);
    await pg.stop();
  }
}, 30_000);
