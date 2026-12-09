import { eq, sql } from "drizzle-orm";
import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";
import { db } from "./db";
import { catalogCsvColumns as columns } from "./catalog-csv-format";
import { catalogNameKey } from "./menu-scanner";
import { products, tenants } from "./schema";
import { catalogProductInput } from "./validation";

export const csvLimitBytes = 128 * 1024;

export function inspectCatalogCsv(input: string) {
  if (new TextEncoder().encode(input).byteLength > csvLimitBytes) return { error: "O arquivo excede 128 KiB." } as const;
  const count = input.split(/\r\n|\n|\r/).length;
  if (count > 2500) return { error: "O arquivo excede o limite de linhas." } as const;
  try {
    const records: string[][] = parse(input, { bom: true, skip_empty_lines: true, max_record_size: 4096 });
    const [header, ...rows] = records;
    if (!header || header.join(",") !== columns.join(",") || !rows.length || rows.length > 200) {
      return { error: "Use os cabeçalhos do arquivo de exemplo e inclua de 1 a 200 produtos." } as const;
    }
    const values: Omit<typeof products.$inferInsert, "tenantId" | "id">[] = [];
    for (const [index, row] of rows.entries()) {
      const [name, description, ingredients, price, imageUrl, stock, sortOrder, featured, published] = row;
      if (![featured, published].every((value) => value === "sim" || value === "nao")) {
        return { error: `Registro ${index + 2}: use sim ou nao para destaque e publicação.` } as const;
      }
      const result = catalogProductInput.safeParse({
        name, description, ingredients, price, imageUrl, stock, sortOrder,
        featured: featured === "sim", isActive: published === "sim",
      });
      if (!result.success) return { error: `Registro ${index + 2}: campos inválidos.` } as const;
      const product = result.data;
      values.push({
        name: product.name, description: product.description, ingredients: product.ingredients, priceCents: product.price,
        imageUrl: product.imageUrl || null, stock: product.stock, sortOrder: product.sortOrder, featured: product.featured, isActive: product.isActive,
      });
    }
    return { values } as const;
  } catch {
    return { error: "Não foi possível ler o CSV. Verifique separadores e aspas." } as const;
  }
}

export async function applyCatalogCsv(tenantId: string, input: string, checkDuplicates = false) {
  const result = inspectCatalogCsv(input);
  if (!result.values) return { error: result.error };
  const rows = result.values.map((product) => ({ ...product, tenantId, isActive: false }));
  if (!checkDuplicates) {
    await db().insert(products).values(rows);
    return { count: rows.length };
  }
  return db().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${tenantId}, 0))`);
    const [tenant] = await tx.select({ id: tenants.id }).from(tenants).where(eq(tenants.id, tenantId));
    if (!tenant) return { error: "Restaurante indisponível." };
    const existing = await tx.select({ name: products.name }).from(products).where(eq(products.tenantId, tenantId));
    const taken = new Set(existing.map(({ name }) => catalogNameKey(name)));
    for (const row of rows) {
      const key = catalogNameKey(row.name);
      if (taken.has(key)) return { error: `O produto “${row.name}” já está no catálogo ou no arquivo.` };
      taken.add(key);
    }
    await tx.insert(products).values(rows);
    return { count: rows.length };
  });
}

export function exportCatalogCsv(products: (typeof import("./schema").products.$inferSelect)[]) {
  return stringify([
    [...columns],
    ...products.map((product) => [
      product.name, product.description, product.ingredients, (product.priceCents / 100).toFixed(2),
      product.imageUrl ?? "", product.stock ?? "", product.sortOrder, product.featured ? "sim" : "nao", product.isActive ? "sim" : "nao",
    ]),
  ], { bom: true, escape_formulas: true });
}
