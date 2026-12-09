import { and, eq, gt, inArray, isNotNull, sql } from "drizzle-orm";
import { resolveOptions } from "./product-options";
import { currentPrice } from "./catalog";
import { db } from "./db";
import { orderItems, orders, products } from "./schema";
import { cartInput } from "./validation";

type CatalogReader = Pick<ReturnType<typeof db>, "select">;

export async function quoteCart(tenantId: string, rawItems: unknown, reader: CatalogReader = db()) {
  const parsed = cartInput.safeParse(rawItems);
  if (!parsed.success) return { error: "Revise os itens e as quantidades do carrinho." } as const;

  const items = parsed.data;
  const catalog = await reader.select({
    id: products.id, name: products.name, priceCents: products.priceCents, stock: products.stock,
    promotionalPriceCents: products.promotionalPriceCents, promoStartsAt: products.promoStartsAt, promoEndsAt: products.promoEndsAt,
    description: products.description, imageUrl: products.imageUrl, optionGroups: products.optionGroups, comboItems: products.comboItems,
  }).from(products).where(and(eq(products.tenantId, tenantId), eq(products.isActive, true), inArray(products.id, items.map((item) => item.productId))));
  if (catalog.length !== items.length) return { error: "Um ou mais produtos não estão disponíveis neste cardápio." } as const;

  const selected = new Map(items.map((item) => [item.productId, item]));
  const tracked = catalog.filter((item) => item.stock !== null).map((item) => item.id);
  const holds = tracked.length ? await reader.select({
    productId: orderItems.productId, count: sql<number>`sum(${orderItems.quantity})::int`,
  }).from(orderItems).innerJoin(orders, and(eq(orders.tenantId, orderItems.tenantId), eq(orders.id, orderItems.orderId)))
    .where(and(eq(orders.tenantId, tenantId), isNotNull(orders.checkout),
      inArray(orders.financialStatus, ["awaiting_payment", "processing"]),
      gt(orders.expiresAt, sql`now()`), inArray(orderItems.productId, tracked)))
    .groupBy(orderItems.productId) : [];
  const held = new Map(holds.map((item) => [item.productId, item.count]));
  if (catalog.some((product) => product.stock !== null && product.stock - (held.get(product.id) ?? 0) < selected.get(product.id)!.quantity)) {
    return { error: "A quantidade selecionada excede o estoque disponível." } as const;
  }
  const now = new Date();
  const lines = [];
  for (const product of catalog) {
    const item = selected.get(product.id)!;
    const options = resolveOptions(product.optionGroups, item.options);
    if (!options) return { error: "Selecione as opções disponíveis para todos os produtos do carrinho." } as const;
    const surcharge = options.reduce((sum, option) => sum + option.surchargeCents, 0);
    const price = currentPrice(product, now) + surcharge;
    lines.push({
      id: product.id, name: product.name, description: product.description, imageUrl: product.imageUrl,
      listPrice: product.priceCents + surcharge, notes: item.notes || null, price, quantity: item.quantity,
      subtotal: price * item.quantity, options, comboItems: product.comboItems,
    });
  }
  return {
    lines,
    subtotal: lines.reduce((sum, line) => sum + line.subtotal, 0),
    discount: lines.reduce((sum, line) => sum + (line.listPrice - line.price) * line.quantity, 0),
  } as const;
}
