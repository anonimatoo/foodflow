import { randomBytes } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "pg";
import { expect, it } from "vitest";
import { runtimeGrants } from "../scripts/runtime-role-checks";
import { smartReleasePending, withReleaseDatabase } from "../scripts/smart-release-db";
import { localMigrationHistory } from "../scripts/migration-history";
import { testPostgres } from "./postgres";

it("recusa migrações divergentes ou anteriores à revisão habilitada", async () => {
  const expected = await localMigrationHistory();
  const ledger = expected.map(({ eventTime, hash }) => ({ created_at: eventTime, hash }));
  expect(smartReleasePending(expected, ledger.slice(0, 24))).toBe(3);
  expect(smartReleasePending(expected, ledger.slice(0, 25))).toBe(2);
  expect(smartReleasePending(expected, ledger)).toBe(0);
  expect(smartReleasePending(expected, ledger.slice(0, 23))).toBeUndefined();
  expect(smartReleasePending(expected, [{ ...ledger[0], hash: "divergente" }, ...ledger.slice(1)])).toBeUndefined();
});

it("migra a base anterior, preserva o produto e verifica privilégios sem exclusão", async () => {
  const baseline = await mkdtemp(join(tmpdir(), "foodflow-release-"));
  try {
    const journal = JSON.parse(await readFile("drizzle/meta/_journal.json", "utf8"));
    journal.entries = journal.entries.slice(0, 24);
    await mkdir(join(baseline, "meta"));
    await writeFile(join(baseline, "meta/_journal.json"), JSON.stringify(journal));
    await Promise.all(journal.entries.map(({ tag }: { tag: string }) => copyFile(`drizzle/${tag}.sql`, join(baseline, `${tag}.sql`))));
    const pg = await testPostgres({ migrationsFolder: baseline });
    try {
      const owner = new Client({ connectionString: pg.url });
      const password = randomBytes(24).toString("hex");
      const pooled = new URL(pg.url);
      pooled.username = "foodflow_homolog_runtime";
      pooled.password = password;
      try {
        await owner.connect();
        await owner.query(`create role foodflow_homolog_runtime login password '${password}'`);
        await owner.query((await runtimeGrants()).replace("ON DATABASE neondb", "ON DATABASE postgres").replaceAll("public.catalog_import_batches, ", "").replace(/^GRANT [^;]*public\.consumer[^;]*;$/gm, ""));
        const before = await owner.query(`with tenant as (
          insert into tenants (slug, trade_name, legal_name, cnpj) values
            ('restaurante-legado', 'Restaurante Legado', 'Restaurante Legado', '11222333000181') returning id
        ) insert into products (tenant_id, name, description, price_cents, is_active)
          select id, 'Produto existente', 'Descrição conservada', 4800, true from tenant
          returning id, name, description, price_cents, is_active`);
        const urls = { direct: pg.url, pooled: pooled.href };
        expect(await withReleaseDatabase(urls, async (db) => {
          expect(await db.pending()).toBe(3);
          await db.migrate();
          expect(await db.pending()).toBe(0);
          return db.missing();
        })).toEqual({ result: [] });
        expect((await owner.query("select id, name, description, price_cents, is_active from products")).rows).toEqual(before.rows);
        expect(await withReleaseDatabase(urls, (db) => db.pending())).toEqual({ result: 0 });
      } finally { await owner.end(); }
    } finally { await pg.stop(); }
  } finally { await rm(baseline, { recursive: true, force: true }); }
}, 30_000);
