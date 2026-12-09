import { and, desc, eq, isNull, or } from "drizzle-orm";
import { db } from "./db";
import { orders, orderPayments } from "./schema";

export async function listFinancialReview(tenantId: string) {
  const rows = await db().select({
    id: orders.id, number: orders.number, totalCents: orders.totalCents, operationalStatus: orders.operationalStatus,
    providerPaymentId: orderPayments.providerPaymentId, confirmedAt: orderPayments.confirmedAt,
  }).from(orders).leftJoin(orderPayments, and(eq(orderPayments.tenantId, orders.tenantId), eq(orderPayments.orderId, orders.id)))
    .where(and(eq(orders.tenantId, tenantId), eq(orders.financialStatus, "approved"),
      or(isNull(orderPayments.providerPaymentId), isNull(orderPayments.confirmedAt), eq(orders.operationalStatus, "awaiting_payment"))))
    .orderBy(desc(orders.number)).limit(50);

  return rows.map((row) => ({
    ...row,
    reasons: [
      !row.providerPaymentId && "Identificador do pagamento ausente.",
      !row.confirmedAt && "Horário de confirmação do provedor ausente.",
      row.operationalStatus === "awaiting_payment" && "Pagamento aprovado no FoodFlow e pedido ainda aguardando liberação.",
    ].filter((reason) => reason !== false),
  }));
}
