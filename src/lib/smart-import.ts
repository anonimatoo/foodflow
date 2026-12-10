import { createHash, randomUUID } from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { inspectCatalogCsv } from "./catalog-csv";
import { db } from "./db";
import { catalogNameKey } from "./menu-scanner";
import { catalogImportBatches, menuCategories, products } from "./schema";
import { catalogProductInput, productInput } from "./validation";

export type ImportSource = typeof catalogImportBatches.$inferSelect.source;
type ImportProduct = Omit<typeof products.$inferInsert, "id" | "tenantId"> & { category?: string };

const textOrNumber = z.union([z.string(), z.number()]);
const structuredRow = z.object({
  nome: z.string().min(2).max(100), preco: textOrNumber,
  categoria: z.string().trim().max(80).optional(),
  descricao: z.string().optional(), ingredientes: z.string().optional(), imagem: z.string().optional(),
  estoque: textOrNumber.optional(), posicao: textOrNumber.optional(), destaque: z.boolean().optional(),
  opcoes: z.string().optional(), combo: z.string().optional(),
  preco_promocional: textOrNumber.optional(), inicio_promocao: z.string().optional(), fim_promocao: z.string().optional(),
});

export function normalizeImportPrice(value: string | number) {
  const cleaned = String(value).trim().replace(/^R\$\s*/, "");
  return /^\d{1,3}(\.\d{3})+,\d{2}$/.test(cleaned) ? cleaned.replaceAll(".", "") : cleaned;
}

function schemaMenuRows(input: unknown) {
  const record = (value: unknown) => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
  const asArray = (value: unknown) => Array.isArray(value) ? value : value == null ? [] : [value];
  const isType = (entry: Record<string, unknown>, type: string) => asArray(entry["@type"]).some((candidate) =>
    candidate === type || candidate === "https://schema.org/" + type || candidate === "http://schema.org/" + type,
  );
  const root = record(input);
  if (!root) return;
  const menus = [root, ...asArray(root["@graph"]).map(record)].filter(
    (entry): entry is Record<string, unknown> => Boolean(entry && isType(entry, "Menu")),
  );
  const rows: Record<string, unknown>[] = [];
  function visit(value: unknown, category: unknown, depth: number) {
    if (depth > 8 || rows.length > 200) return;
    for (const child of asArray(value)) {
      const entry = record(child);
      if (!entry) continue;
      if (isType(entry, "MenuItem")) {
        const [offer] = asArray(entry.offers);
        const price = record(offer);
        rows.push({
          nome: entry.name, preco: price?.priceCurrency === "BRL" && asArray(entry.offers).length === 1 ? price.price : undefined,
          categoria: category, descricao: typeof entry.description === "string" ? entry.description : undefined,
          imagem: typeof entry.image === "string" ? entry.image : undefined,
        });
        if (rows.length > 200) return;
      } else if (isType(entry, "Menu") || isType(entry, "MenuSection")) {
        const label = isType(entry, "MenuSection") ? entry.name : category;
        visit(entry.hasMenuItem, label, depth + 1);
        visit(entry.hasMenuSection, label, depth + 1);
      }
    }
  }
  visit(menus, undefined, 0);
  return rows;
}

export function readSmartCatalog(input: string, source: ImportSource): { values: ImportProduct[] } | { error: string } {
  if (["csv", "pdf", "photo", "text"].includes(source)) {
    const result = inspectCatalogCsv(input);
    return result.values ? { values: result.values } : { error: result.error };
  }
  let raw: unknown;
  try { raw = JSON.parse(input.replace(/^\uFEFF/, "")); } catch { return { error: "O arquivo estruturado está malformado." }; }
  if (source === "json" && !Array.isArray(raw)) raw = schemaMenuRows(raw);
  if (!Array.isArray(raw) || !raw.length || raw.length > 200) return { error: "Inclua de 1 a 200 produtos." };
  const values: ImportProduct[] = [];
  for (const [index, row] of raw.entries()) {
    const parsed = structuredRow.safeParse(row);
    if (!parsed.success) return { error: `Registro ${index + 1}: informe nome e preço e revise os campos.` };
    const data = parsed.data;
    const result = catalogProductInput.safeParse({
      name: data.nome, price: normalizeImportPrice(data.preco), description: data.descricao ?? "",
      ingredients: data.ingredientes, imageUrl: data.imagem ?? "", stock: String(data.estoque ?? ""),
      sortOrder: String(data.posicao ?? index), featured: data.destaque, optionGroups: data.opcoes,
      comboItems: data.combo, promotionalPrice: data.preco_promocional === undefined ? "" : normalizeImportPrice(data.preco_promocional),
      promoStartsAt: data.inicio_promocao ?? "", promoEndsAt: data.fim_promocao ?? "",
    });
    if (!result.success || data.categoria?.length === 1) return { error: `Registro ${index + 1}: revise preço, categoria e demais campos.` };
    const { price, promotionalPrice, imageUrl, ...details } = result.data;
    values.push({ ...details, priceCents: price, promotionalPriceCents: promotionalPrice, imageUrl: imageUrl || null, category: data.categoria || undefined });
  }
  return { values };
}

const correction = z.object({
  row: z.number().int().nonnegative(),
  name: productInput.shape.name.optional(),
  description: productInput.shape.description.optional(),
  price: productInput.shape.price.optional(),
  category: z.string().trim().max(80).refine((name) => !name || name.length >= 2).optional(),
});

export function reviseImportRows(values: ImportProduct[], raw: string) {
  if (new TextEncoder().encode(raw).byteLength > 128 * 1024) return { error: "O tamanho das correções excede o limite." } as const;
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { return { error: "As correções estão malformadas." } as const; }
  const edits = z.array(correction).max(values.length).safeParse(payload);
  if (!edits.success) return { error: "Revise os campos corrigidos." } as const;
  const result = [...values];
  const seen = new Set<number>();
  for (const { row, name, description, price, category } of edits.data) {
    if (!values[row] || seen.has(row)) return { error: "Uma correção não corresponde ao arquivo revisado." } as const;
    seen.add(row);
    const item = values[row];
    if (price !== undefined && item.promotionalPriceCents != null && price <= item.promotionalPriceCents) {
      return { error: `Registro ${row + 1}: mantenha o preço acima da promoção informada no arquivo.` } as const;
    }
    result[row] = { ...item, name: name ?? item.name, description: description ?? item.description, priceCents: price ?? item.priceCents,
      ...(category === undefined ? {} : { category: category || undefined }) };
  }
  return { values: result } as const;
}

const key = (name: string) => catalogNameKey(name);
export const catalogImportDigest = (values: ImportProduct[]) => createHash("sha256").update(JSON.stringify(values)).digest("hex");

function classify(values: ImportProduct[], names: string[]) {
  const taken = new Set(names.map(key));
  return values.map((product) => {
    const normalized = key(product.name);
    const duplicate = taken.has(normalized);
    taken.add(normalized);
    return { product, duplicate };
  });
}

export async function reviewSmartCatalog(tenantId: string, values: ImportProduct[]) {
  const existing = await db().select({ name: products.name }).from(products)
    .where(and(eq(products.tenantId, tenantId), eq(products.importWithdrawn, false)));
  return classify(values, existing.map(({ name }) => name));
}

export async function commitSmartCatalog(tenantId: string, actorId: string, source: ImportSource, values: ImportProduct[], skipDuplicates: boolean) {
  const digest = catalogImportDigest(values);
  return db().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"import:" + tenantId}, 0))`);
    const [done] = await tx.select({ id: catalogImportBatches.id }).from(catalogImportBatches)
      .where(and(eq(catalogImportBatches.tenantId, tenantId), eq(catalogImportBatches.digest, digest)));
    if (done) return { duplicateBatch: true } as const;
    const existing = await tx.select({ name: products.name }).from(products)
      .where(and(eq(products.tenantId, tenantId), eq(products.importWithdrawn, false)));
    const reviewed = classify(values, existing.map(({ name }) => name));
    if (!skipDuplicates && reviewed.some((entry) => entry.duplicate)) return { error: "Há produtos duplicados. Revise o arquivo ou confirme que quer ignorá-los." } as const;
    const rows = reviewed.filter((entry) => !entry.duplicate).map((entry) => entry.product);
    if (!rows.length) return { error: "Nenhum produto novo disponível para importar." } as const;
    const categories = await tx.select({ id: menuCategories.id, name: menuCategories.name }).from(menuCategories)
      .where(and(eq(menuCategories.tenantId, tenantId), sql`${menuCategories.parentId} is null`));
    const byName = new Map(categories.map((category) => [key(category.name), category.id]));
    const insert = [];
    for (const { category, ...product } of rows) {
      let categoryId = category ? byName.get(key(category)) : undefined;
      if (category && !categoryId) {
        const [created] = await tx.insert(menuCategories).values({ name: category, tenantId })
          .onConflictDoNothing().returning({ id: menuCategories.id });
        if (!created) throw new Error("Categoria alterada durante a importação.");
        categoryId = created.id;
        byName.set(key(category), categoryId);
      }
      insert.push({ ...product, id: randomUUID(), tenantId, categoryId, isActive: false });
    }
    await tx.insert(products).values(insert);
    const snapshots = await tx.select({ id: products.id, row: sql<Record<string, unknown>>`to_jsonb(${products})` }).from(products)
      .where(and(eq(products.tenantId, tenantId), inArray(products.id, insert.map((row) => row.id))));
    const [batch] = await tx.insert(catalogImportBatches).values({ tenantId, actorId, digest, source, snapshots }).returning({ id: catalogImportBatches.id });
    return { count: insert.length, batchId: batch.id } as const;
  });
}

export async function listSmartBatches(tenantId: string) {
  return db().select({ id: catalogImportBatches.id, source: catalogImportBatches.source,
    count: sql<number>`jsonb_array_length(${catalogImportBatches.snapshots})`,
    createdAt: catalogImportBatches.createdAt, withdrawnAt: catalogImportBatches.withdrawnAt,
  }).from(catalogImportBatches).where(eq(catalogImportBatches.tenantId, tenantId))
    .orderBy(desc(catalogImportBatches.createdAt)).limit(8);
}

export async function withdrawSmartBatch(tenantId: string, batchId: string) {
  return db().transaction(async (tx) => {
    const scope = and(eq(catalogImportBatches.tenantId, tenantId), eq(catalogImportBatches.id, batchId));
    const [batch] = await tx.select().from(catalogImportBatches).where(scope).for("update");
    if (!batch || batch.withdrawnAt) return;
    const candidates = await tx.execute(sql`update products as p set import_withdrawn = true
      from jsonb_array_elements(${JSON.stringify(batch.snapshots)}::jsonb) as snapshot
      where p.tenant_id = ${tenantId} and p.id = (snapshot->>'id')::uuid and not p.is_active
        and to_jsonb(p) = snapshot->'row'
        and not exists (select 1 from recipes where tenant_id = p.tenant_id and product_id = p.id)
        and not exists (select 1 from order_items where tenant_id = p.tenant_id and product_id = p.id)
      returning p.id`);
    await tx.update(catalogImportBatches).set({ withdrawnAt: new Date() }).where(scope);
    return { withdrawn: candidates.rows.length, kept: batch.snapshots.length - candidates.rows.length };
  });
}
