import { and, eq, gt, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "./db";
import { checkoutCoupons, couponRedemptions, orders } from "./schema";

export const couponCode = z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,28}$/);
type CatalogReader = Pick<ReturnType<typeof db>, "select">;

export function calculateDiscount(kind: "fixed" | "percent", amount: number, subtotal: number) {
  const discount = kind === "fixed" ? amount : Number(BigInt(subtotal) * BigInt(amount) / 10000n);
  return Math.max(0, Math.min(subtotal - 1, discount));
}

export async function quoteCoupon(tenantId: string, rawCode: unknown, subtotal: number, reader: CatalogReader = db()) {
  const code = couponCode.safeParse(rawCode);
  if (!code.success) return null;
  const [coupon] = await reader.select().from(checkoutCoupons).where(and(eq(checkoutCoupons.tenantId, tenantId),
    eq(checkoutCoupons.code, code.data), eq(checkoutCoupons.active, true)));
  if (!coupon || subtotal < coupon.minimumCents || (coupon.expiresAt && coupon.expiresAt <= new Date())) return null;
  if (coupon.maxUses !== null) {
    const [{ used }] = await reader.select({ used: sql<number>`count(*)::integer` }).from(couponRedemptions)
      .innerJoin(orders, and(eq(orders.id, couponRedemptions.orderId), eq(orders.tenantId, couponRedemptions.tenantId)))
      .where(and(eq(couponRedemptions.tenantId, tenantId), eq(couponRedemptions.couponId, coupon.id), or(
        inArray(orders.financialStatus, ["approved", "partially_refunded", "refunded", "disputed"]),
        and(inArray(orders.financialStatus, ["awaiting_payment", "processing"]), gt(orders.expiresAt, sql`now()`)),
      )));
    if (used >= coupon.maxUses) return null;
  }
  const discountCents = calculateDiscount(coupon.kind, coupon.amount, subtotal);
  return discountCents > 0 ? { id: coupon.id, code: coupon.code, discountCents } : null;
}
