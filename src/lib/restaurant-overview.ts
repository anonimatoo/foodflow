import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import { db } from "./db";
import { ingredientMovements, ingredients, orderItems, orderPayments, orders, products } from "./schema";

export async function restaurantOverview(tenantId: string) {
  const since = (period: "day" | "week" | "month") =>
    sql`date_trunc(${period}, now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'`;
  const approved = sql`${orders.financialStatus} = 'approved' and ${orderPayments.confirmedAt} is not null`;
  const total = (period: "day" | "week" | "month") => sql<number>`
    coalesce(sum(${orders.totalCents}) filter (where ${approved} and ${orderPayments.confirmedAt} >= ${since(period)}), 0)
  `.mapWith(Number);
  const [stats, critical, popular, movements] = await Promise.all([
    db().select({
      today: total("day"), week: total("week"), month: total("month"),
      paidToday: sql<number>`count(${orders.totalCents}) filter (where ${approved} and ${orderPayments.confirmedAt} >= ${since("day")})`.mapWith(Number),
      previousWeek: sql<number>`coalesce(sum(${orders.totalCents}) filter (where ${approved} and
        ${orderPayments.confirmedAt} >= ${since("week")} - interval '7 days' and ${orderPayments.confirmedAt} < ${since("week")}), 0)`.mapWith(Number),
      orderCount: count(),
      pending: sql<number>`coalesce(sum(${orders.totalCents}) filter (where
        ${orders.financialStatus} in ('awaiting_payment', 'processing') and ${orders.expiresAt} > now()), 0)`.mapWith(Number),
      preparing: sql<number>`count(*) filter (where ${orders.financialStatus} = 'approved' and ${orders.operationalStatus} = 'preparing')`.mapWith(Number),
    }).from(orders).leftJoin(orderPayments, and(eq(orderPayments.tenantId, orders.tenantId), eq(orderPayments.orderId, orders.id)))
      .where(eq(orders.tenantId, tenantId)),
    db().select({ id: ingredients.id, name: ingredients.name }).from(ingredients)
      .where(and(eq(ingredients.tenantId, tenantId), sql`${ingredients.balance} < ${ingredients.minimum}`))
      .orderBy(asc(ingredients.name)).limit(5),
    db().select({ id: products.id, name: products.name, quantity: sql<number>`sum(${orderItems.quantity})`.mapWith(Number) })
      .from(orders).innerJoin(orderPayments, and(eq(orderPayments.tenantId, orders.tenantId), eq(orderPayments.orderId, orders.id)))
      .innerJoin(orderItems, and(eq(orderItems.tenantId, orders.tenantId), eq(orderItems.orderId, orders.id)))
      .innerJoin(products, and(eq(products.tenantId, orderItems.tenantId), eq(products.id, orderItems.productId)))
      .where(and(eq(orders.tenantId, tenantId), approved, sql`${orderPayments.confirmedAt} >= ${since("month")}`))
      .groupBy(products.id, products.name).orderBy(desc(sql`sum(${orderItems.quantity})`), asc(products.name)).limit(5),
    db().select({
      purchases: sql<number>`coalesce(sum(${ingredientMovements.costCents}) filter (where ${ingredientMovements.kind} = 'purchase'), 0)`.mapWith(Number),
      wastes: sql<number>`count(*) filter (where ${ingredientMovements.kind} = 'waste')`.mapWith(Number),
    }).from(ingredientMovements).where(and(eq(ingredientMovements.tenantId, tenantId),
      sql`${ingredientMovements.createdAt} >= ${since("month")}`)),
  ]);
  return { ...stats[0], critical, popular, ...movements[0] };
}
