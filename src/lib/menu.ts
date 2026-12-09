import { asc, eq } from "drizzle-orm";
import { db } from "./db";
import { products, tenants, tenantSettings } from "./schema";

export function listProducts(tenantId: string) {
  return db().select().from(products).where(eq(products.tenantId, tenantId)).orderBy(asc(products.name), asc(products.id));
}

export async function publicRestaurant(slug: string) {
  const [restaurant] = await db().select().from(tenants).where(eq(tenants.slug, slug));
  return restaurant;
}

export async function restaurantSettings(tenantId: string) {
  const [settings] = await db().select().from(tenantSettings).where(eq(tenantSettings.tenantId, tenantId));
  return settings;
}
