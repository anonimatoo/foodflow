import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "./db";
import { products, tenants, tenantSettings } from "./schema";

export function listProducts(tenantId: string, publicOnly = false) {
  return db().select().from(products).where(and(eq(products.tenantId, tenantId), eq(products.importWithdrawn, false), publicOnly ? eq(products.isActive, true) : undefined))
    .orderBy(desc(products.featured), asc(products.sortOrder), asc(products.name), asc(products.id));
}

export async function publicRestaurant(slug: string) {
  const [restaurant] = await db().select().from(tenants).where(eq(tenants.slug, slug));
  return restaurant;
}

export async function restaurantSettings(tenantId: string) {
  const [settings] = await db().select().from(tenantSettings).where(eq(tenantSettings.tenantId, tenantId));
  return settings;
}
