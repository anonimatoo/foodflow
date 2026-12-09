import { and, eq, inArray } from "drizzle-orm";
import { db } from "./db";
import { products } from "./schema";
import { cartInput } from "./validation";

type CatalogReader = Pick<ReturnType<typeof db>, "select">;

export async function quoteCart(tenantId: string, rawItems: unknown, reader: CatalogReader = db()) {
  const parsed = cartInput.safeParse(rawItems);
  if (!parsed.success) return { error: "Revise os itens e as quantidades do carrinho." } as const;

  const items = parsed.data;
  const catalog = await reader.select({
    id: products.id, name: products.name, price: products.priceCents,
  }).from(products).where(and(eq(products.tenantId, tenantId), inArray(products.id, items.map((item) => item.productId))));
  if (catalog.length !== items.length) return { error: "Um ou mais produtos não estão disponíveis neste cardápio." } as const;

  const quantities = new Map(items.map((item) => [item.productId, item.quantity]));
  const lines = catalog.map((product) => {
    const quantity = quantities.get(product.id)!;
    return { ...product, quantity, subtotal: product.price * quantity };
  });
  return { lines, subtotal: lines.reduce((sum, line) => sum + line.subtotal, 0) } as const;
}
