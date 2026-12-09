import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { db } from "./db";
import { menuCategories, orderItems, orders, products } from "./schema";

type CatalogPrice = Pick<typeof products.$inferSelect, "priceCents" | "promotionalPriceCents" | "promoStartsAt" | "promoEndsAt">;

export function currentPrice(product: CatalogPrice, now: Date) {
  if (product.promotionalPriceCents !== null && product.promoStartsAt && product.promoEndsAt &&
      now >= product.promoStartsAt && now < product.promoEndsAt) return product.promotionalPriceCents;
  return product.priceCents;
}

export function listCategories(tenantId: string) {
  return db().select().from(menuCategories).where(eq(menuCategories.tenantId, tenantId))
    .orderBy(asc(menuCategories.sortOrder), asc(menuCategories.name), asc(menuCategories.id));
}

export async function createCategory(tenantId: string, name: string, parentId: string | null, sortOrder: number) {
  if (parentId) {
    const [parent] = await db().select({ id: menuCategories.id }).from(menuCategories)
      .where(and(eq(menuCategories.tenantId, tenantId), eq(menuCategories.id, parentId), isNull(menuCategories.parentId)));
    if (!parent) return false;
  }
  const [category] = await db().insert(menuCategories).values({ tenantId, name, parentId, sortOrder })
    .onConflictDoNothing().returning({ id: menuCategories.id });
  return Boolean(category);
}

export async function saveProduct(tenantId: string, values: Omit<typeof products.$inferInsert, "tenantId" | "id">, productId?: string) {
  if (values.categoryId) {
    const [category] = await db().select({ id: menuCategories.id }).from(menuCategories)
      .where(and(eq(menuCategories.tenantId, tenantId), eq(menuCategories.id, values.categoryId)));
    if (!category) return false;
  }
  if (!productId) {
    await db().insert(products).values({ ...values, tenantId });
    return true;
  }
  const [saved] = await db().update(products).set(values)
    .where(and(eq(products.tenantId, tenantId), eq(products.id, productId))).returning({ id: products.id });
  return Boolean(saved);
}

export async function duplicateProduct(tenantId: string, productId: string) {
  const [source] = await db().select().from(products).where(and(eq(products.tenantId, tenantId), eq(products.id, productId)));
  if (!source) return false;
  const { id: ignoredId, ...details } = source;
  void ignoredId;
  await db().insert(products).values({ ...details, name: source.name.slice(0, 91) + " (cópia)", isActive: false });
  return true;
}

export async function quickProduct(tenantId: string, productId: string, priceCents: number, isActive: boolean) {
  const removePromo = sql`${products.promotionalPriceCents} >= ${priceCents}`;
  const [updated] = await db().update(products).set({
    priceCents, isActive,
    promotionalPriceCents: sql`case when ${removePromo} then null else ${products.promotionalPriceCents} end`,
    promoStartsAt: sql`case when ${removePromo} then null else ${products.promoStartsAt} end`,
    promoEndsAt: sql`case when ${removePromo} then null else ${products.promoEndsAt} end`,
  }).where(and(eq(products.id, productId), eq(products.tenantId, tenantId))).returning({ id: products.id });
  return Boolean(updated);
}

export function presentProducts(items: (typeof products.$inferSelect)[], now = new Date()) {
  return items.map(({ id, name, description, imageUrl, ingredients, stock, featured, categoryId, optionGroups, comboItems, ...price }) => ({
    id, name, description, imageUrl, ingredients, stock, featured, categoryId, optionGroups, comboItems,
    priceCents: currentPrice(price, now), listPriceCents: price.priceCents,
  }));
}

export async function bestSellingProductIds(tenantId: string) {
  const approved = await db().select({ id: orderItems.productId, quantity: sql<number>`sum(${orderItems.quantity})` })
    .from(orderItems)
    .innerJoin(orders, and(eq(orders.tenantId, orderItems.tenantId), eq(orders.id, orderItems.orderId)))
    .where(and(eq(orders.tenantId, tenantId), eq(orders.financialStatus, "approved"),
      sql`${orders.operationalStatus} in ('confirmed', 'preparing', 'ready', 'out_for_delivery', 'completed')`))
    .groupBy(orderItems.productId)
    .orderBy(sql`sum(${orderItems.quantity}) desc`, asc(orderItems.productId)).limit(3);
  return approved.map((item) => item.id);
}
