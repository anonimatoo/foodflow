import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { quoteCart } from "./checkout";
import { db } from "./db";
import { orderItems, orders, orderSequences } from "./schema";
import { cartInput } from "./validation";

type OrderResult = { order: typeof orders.$inferSelect; error?: never } | { order?: never; error: string };

const draftInput = z.object({
  key: z.uuid(),
  items: cartInput,
  expectedSubtotalCents: z.number().int().positive(),
});

export async function createUnpaidOrder(tenantId: string, rawInput: unknown): Promise<OrderResult> {
  const parsed = draftInput.safeParse(rawInput);
  if (!parsed.success) return { error: "invalid_request" } as const;
  const { key, items, expectedSubtotalCents } = parsed.data;
  const sortedItems = [...items].sort((left, right) => left.productId.localeCompare(right.productId));
  const requestHash = createHash("sha256")
    .update(JSON.stringify([sortedItems, expectedSubtotalCents]))
    .digest("hex");

  return db().transaction(async (tx) => {
    // Same-tenant requests serialize before reading the idempotency key or allocating a number.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${tenantId}, 0))`);
    const [previous] = await tx.select().from(orders)
      .where(and(eq(orders.tenantId, tenantId), eq(orders.idempotencyKey, key)));
    if (previous) {
      return previous.requestHash === requestHash ? { order: previous } : { error: "idempotency_conflict" } as const;
    }

    const quote = await quoteCart(tenantId, sortedItems, tx);
    if (!("lines" in quote) || !quote.lines) return { error: "invalid_cart" } as const;
    if (quote.subtotal !== expectedSubtotalCents) return { error: "price_changed" } as const;

    const [sequence] = await tx.insert(orderSequences).values({ tenantId, lastNumber: 1 })
      .onConflictDoUpdate({
        target: orderSequences.tenantId,
        set: { lastNumber: sql`${orderSequences.lastNumber} + 1` },
      }).returning({ number: orderSequences.lastNumber });

    const [order] = await tx.insert(orders).values({
      tenantId,
      number: sequence.number,
      idempotencyKey: key,
      requestHash,
      subtotalCents: quote.subtotal,
      expiresAt: sql`now() + interval '30 minutes'`,
    }).returning();

    await tx.insert(orderItems).values(quote.lines.map((line) => ({
      tenantId, orderId: order.id, productId: line.id, productName: line.name,
      unitPriceCents: line.price, quantity: line.quantity,
    })));
    return { order };
  });
}
