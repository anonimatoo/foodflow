import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "./db";
import { orderItems, orders } from "./schema";

export const ticketWidths = ["58", "80"] as const;

export function mayPrintKitchenTicket(role: string) {
  return ["owner", "manager", "kitchen", "attendant", "driver"].includes(role);
}

export async function kitchenTicket(tenantId: string, orderId: string, role: string) {
  if (!mayPrintKitchenTicket(role)) return;
  const driver = role === "driver";
  const [order] = await db().select({
    id: orders.id, number: orders.number, createdAt: orders.createdAt,
    modality: sql<"pickup" | "delivery" | null>`${orders.checkout}->>'modality'`,
    address: driver ? sql<string | null>`${orders.checkout}->>'address'` : sql<null>`null`,
  }).from(orders).where(and(eq(orders.tenantId, tenantId), eq(orders.id, orderId),
    eq(orders.financialStatus, "approved"),
    inArray(orders.operationalStatus, driver ? ["ready", "out_for_delivery"] : ["confirmed", "preparing", "ready", "out_for_delivery", "completed"]),
    driver ? sql`${orders.checkout}->>'modality' = 'delivery'` : undefined));
  if (!order) return;

  const items = await db().select({
    id: orderItems.id, name: orderItems.productName, quantity: orderItems.quantity,
    options: orderItems.options, combo: orderItems.comboItems, notes: orderItems.notes,
  }).from(orderItems).where(and(eq(orderItems.tenantId, tenantId), eq(orderItems.orderId, order.id)))
    .orderBy(asc(orderItems.productName), asc(orderItems.id));
  return { number: order.number, createdAt: order.createdAt, modality: order.modality, address: order.address, items };
}
