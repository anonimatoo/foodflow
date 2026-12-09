import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { quoteCart } from "./checkout";
import { sandboxCommissionCents } from "./mercado-pago/split";
import { db } from "./db";
import { orderItems, orderPayments, orders, orderSequences, tenants, tenantSettings } from "./schema";
import { storeOpen } from "./store-hours";
import { checkoutTermsVersion } from "./checkout-policies";
import { cartInput, checkoutGuest } from "./validation";

type OrderResult = { order: typeof orders.$inferSelect; error?: never } | { order?: never; error: string };

const draftInput = z.object({
  key: z.uuid(),
  items: cartInput,
  expectedSubtotalCents: z.number().int().positive(),
  expectedTotalCents: z.number().int().positive().optional(),
  guest: checkoutGuest.optional(),
  method: z.enum(["pix", "card"]).default("pix"),
});

export async function createUnpaidOrder(tenantId: string, rawInput: unknown, sellerId?: string): Promise<OrderResult> {
  const parsed = draftInput.safeParse(rawInput);
  if (!parsed.success) return { error: "invalid_request" } as const;
  const { key, items, expectedSubtotalCents, expectedTotalCents, guest, method } = parsed.data;
  if (guest && (!sellerId || !expectedTotalCents)) return { error: "payment_unavailable" };
  const requestGuest = guest ? { ...guest, address: guest.modality === "pickup" ? "" : guest.address } : undefined;
  const sortedItems = [...items].sort((left, right) => left.productId.localeCompare(right.productId));
  const requestHash = createHash("sha256")
    .update(JSON.stringify(requestGuest ? [sortedItems, expectedSubtotalCents, expectedTotalCents, requestGuest, sellerId, method] : [sortedItems, expectedSubtotalCents]))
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

    let checkout: typeof orders.$inferInsert.checkout;
    let deliveryFeeCents = 0;
    if (requestGuest) {
      const [details] = await tx.select().from(tenants)
        .leftJoin(tenantSettings, eq(tenantSettings.tenantId, tenants.id)).where(eq(tenants.id, tenantId));
      const settings = details?.tenant_settings;
      if (!details || !settings?.preparationMinutes) return { error: "service_unavailable" };
      if (storeOpen(settings.serviceHours) === false) return { error: "store_closed" };
      if (quote.subtotal < settings.minimumCents) return { error: "minimum_not_met" };
      if (requestGuest.modality === "delivery") {
        if (settings.deliveryFeeCents === null) return { error: "delivery_unavailable" };
        deliveryFeeCents = settings.deliveryFeeCents;
      }
      if (quote.subtotal + deliveryFeeCents !== expectedTotalCents) return { error: "price_changed" };
      checkout = {
        customerName: requestGuest.customerName, email: requestGuest.email, phone: requestGuest.phone, modality: requestGuest.modality,
        address: requestGuest.address, shopName: details.tenants.tradeName, legalName: details.tenants.legalName,
        cnpj: details.tenants.cnpj, preparationMinutes: settings.preparationMinutes, termsVersion: checkoutTermsVersion, whatsappReminder: requestGuest.whatsappReminder === "on",
      };
    }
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
      subtotalCents: quote.subtotal + quote.discount,
      discountCents: quote.discount,
      deliveryFeeCents,
      totalCents: quote.subtotal + deliveryFeeCents,
      checkout,
      expiresAt: sql`now() + interval '30 minutes'`,
    }).returning();

    if (checkout && sellerId) {
      await tx.insert(orderPayments).values({
        tenantId, orderId: order.id, sellerId, method,
        commissionCents: sandboxCommissionCents(sellerId, quote.subtotal + deliveryFeeCents),
      });
    }
    await tx.insert(orderItems).values(quote.lines.map((line) => ({
      tenantId, orderId: order.id, productId: line.id, productName: line.name,
      unitPriceCents: line.price, quantity: line.quantity, listPriceCents: line.listPrice,
      description: line.description, imageUrl: line.imageUrl, notes: line.notes, options: line.options, comboItems: line.comboItems,
    })));
    return { order };
  });
}
