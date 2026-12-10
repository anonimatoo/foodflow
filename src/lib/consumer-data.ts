import { and, desc, eq } from "drizzle-orm";
import { db } from "./db";
import { consumerAddresses, consumerFavorites, consumerOrders, orders, products } from "./schema";
import { currentConsumer } from "./consumer-accounts";

export function accountAddresses(tenantId: string, consumerId: string) {
  return db().select({
    id: consumerAddresses.id, label: consumerAddresses.label, cep: consumerAddresses.cep, street: consumerAddresses.street,
    number: consumerAddresses.number, complement: consumerAddresses.complement, neighborhood: consumerAddresses.neighborhood,
    city: consumerAddresses.city, state: consumerAddresses.state, reference: consumerAddresses.reference,
  }).from(consumerAddresses)
    .where(and(eq(consumerAddresses.tenantId, tenantId), eq(consumerAddresses.consumerId, consumerId)))
    .orderBy(consumerAddresses.label, consumerAddresses.id).limit(8);
}

export function accountFavorites(tenantId: string, consumerId: string) {
  return db().select({ id: products.id, name: products.name }).from(consumerFavorites)
    .innerJoin(products, and(eq(products.id, consumerFavorites.productId), eq(products.tenantId, consumerFavorites.tenantId)))
    .where(and(eq(consumerFavorites.tenantId, tenantId), eq(consumerFavorites.consumerId, consumerId), eq(products.isActive, true)))
    .orderBy(products.name, products.id);
}

export function accountOrders(tenantId: string, consumerId: string) {
  return db().select({ id: orders.id, number: orders.number, date: orders.createdAt, total: orders.totalCents,
    financial: orders.financialStatus, operation: orders.operationalStatus }).from(consumerOrders)
    .innerJoin(orders, and(eq(orders.id, consumerOrders.orderId), eq(orders.tenantId, consumerOrders.tenantId)))
    .where(and(eq(consumerOrders.tenantId, tenantId), eq(consumerOrders.consumerId, consumerId)))
    .orderBy(desc(orders.createdAt), desc(orders.id)).limit(30);
}

export async function canTrackConsumerOrder(tenantId: string, orderId: string, privateOrder: boolean) {
  if (!privateOrder) return true;
  const [owner] = await db().select({ id: consumerOrders.consumerId }).from(consumerOrders)
    .where(and(eq(consumerOrders.tenantId, tenantId), eq(consumerOrders.orderId, orderId)));
  return Boolean(owner && (await currentConsumer(tenantId))?.id === owner.id);
}
