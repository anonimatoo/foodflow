import { and, desc, eq, inArray, isNull, lt, or } from "drizzle-orm";
import { db } from "./db";
import { ingredients, orders, orderIngredientUsage, orderPayments } from "./schema";

export async function listFinancialReview(tenantId: string) {
  const rows = await db().select({
    id: orders.id, number: orders.number, totalCents: orders.totalCents, operationalStatus: orders.operationalStatus,
    providerPaymentId: orderPayments.providerPaymentId, confirmedAt: orderPayments.confirmedAt,
  }).from(orders).leftJoin(orderPayments, and(eq(orderPayments.tenantId, orders.tenantId), eq(orderPayments.orderId, orders.id)))
    .where(and(eq(orders.tenantId, tenantId), eq(orders.financialStatus, "approved"),
      or(isNull(orderPayments.providerPaymentId), isNull(orderPayments.confirmedAt), eq(orders.operationalStatus, "awaiting_payment"))))
    .orderBy(desc(orders.number)).limit(50);

  const held = rows.filter(({ operationalStatus }) => operationalStatus === "awaiting_payment").map(({ id }) => id);
  const shortages = held.length ? await db().select({
    orderId: orderIngredientUsage.orderId, ingredient: ingredients.name, unit: ingredients.unit,
    required: orderIngredientUsage.quantity, available: ingredients.balance,
  }).from(orderIngredientUsage).innerJoin(ingredients, and(eq(ingredients.id, orderIngredientUsage.ingredientId),
    eq(ingredients.tenantId, orderIngredientUsage.tenantId)))
    .where(and(eq(orderIngredientUsage.tenantId, tenantId), inArray(orderIngredientUsage.orderId, held),
      isNull(orderIngredientUsage.consumedAt), lt(ingredients.balance, orderIngredientUsage.quantity)))
    .orderBy(ingredients.name) : [];

  return rows.map((row) => ({
    ...row,
    shortages: shortages.filter((shortage) => shortage.orderId === row.id),
    reasons: [
      !row.providerPaymentId && "Identificador do pagamento ausente.",
      !row.confirmedAt && "Horário de confirmação do provedor ausente.",
      row.operationalStatus === "awaiting_payment" && "Pagamento aprovado no FoodFlow e pedido ainda aguardando liberação.",
    ].filter((reason) => reason !== false),
  }));
}
