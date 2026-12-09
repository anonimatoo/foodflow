import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "./db";
import { orderItems, orders } from "./schema";

const states = ["confirmed", "preparing", "ready", "out_for_delivery"] as const;
type KitchenState = (typeof states)[number];
type Order = typeof orders.$inferSelect;

export function mayUseKitchen(role: string) {
  return ["owner", "manager", "kitchen", "attendant", "driver"].includes(role);
}

export async function kitchenOrders(tenantId: string, role: string) {
  const active = await db().select().from(orders).where(and(
    eq(orders.tenantId, tenantId), eq(orders.financialStatus, "approved"),
    inArray(orders.operationalStatus, role === "driver" ? ["ready", "out_for_delivery"] : states),
    role === "driver" ? sql`${orders.checkout}->>'modality' = 'delivery'` : undefined,
  )).orderBy(asc(orders.createdAt), asc(orders.id)).limit(100);
  if (!active.length) return [];
  const items = await db().select().from(orderItems).where(and(eq(orderItems.tenantId, tenantId),
    inArray(orderItems.orderId, active.map((order) => order.id))));
  return active.map((order) => ({
    id: order.id, number: order.number, createdAt: order.createdAt.toISOString(), state: order.operationalStatus,
    modality: order.checkout?.modality,
    deliveryAddress: ["owner", "manager", "attendant", "driver"].includes(role) &&
      ["ready", "out_for_delivery"].includes(order.operationalStatus) && order.checkout?.modality === "delivery"
      ? order.checkout.address : undefined,
    preparationMinutes: order.checkout?.preparationMinutes,
    items: items.filter((item) => item.orderId === order.id).map(({ id, productName, quantity, notes, options, comboItems }) => ({ id, productName, quantity, notes, options, comboItems })),
  }));
}

export async function advanceKitchenOrder(tenantId: string, id: string, from: KitchenState, role: string) {
  if (!mayUseKitchen(role) || (role === "driver" && from !== "ready" && from !== "out_for_delivery")) return false;
  return db().transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(and(
      eq(orders.tenantId, tenantId), eq(orders.id, id), eq(orders.financialStatus, "approved"), eq(orders.operationalStatus, from),
    )).for("update");
    if (!order || (role === "driver" && order.checkout?.modality !== "delivery")) return false;
    const next: Record<KitchenState, Order["operationalStatus"]> = {
      confirmed: "preparing", preparing: "ready",
      ready: order.checkout?.modality === "delivery" ? "out_for_delivery" : "completed",
      out_for_delivery: "completed",
    };
    await tx.update(orders).set({ operationalStatus: next[from] }).where(and(eq(orders.tenantId, tenantId), eq(orders.id, id)));
    return true;
  });
}
