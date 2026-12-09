import { asc, eq } from "drizzle-orm";
import { db } from "./db";
import { products } from "./schema";

export function listProducts(tenantId: string) {
  return db().select().from(products).where(eq(products.tenantId, tenantId)).orderBy(asc(products.name), asc(products.id));
}

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export function formatPrice(cents: number) {
  return currency.format(cents / 100);
}
