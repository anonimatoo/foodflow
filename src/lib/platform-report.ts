import { eq, sql } from "drizzle-orm";
import { db } from "./db";
import { billingAccounts, financialAudit, orderPayments, orders, platformOperatingCosts, tenants, users } from "./schema";

export async function platformReport() {
  const monthStart = sql`(date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')`;
  const [restaurants, accountUsers, contracts, revenue, costs, commissions] = await Promise.all([
    db().select({ count: sql<number>`count(*)::int` }).from(tenants),
    db().select({ count: sql<number>`count(*)::int` }).from(users),
    db().select({
      active: sql<number>`count(*) filter (where ${billingAccounts.state} = 'active')::int`,
      overdue: sql<number>`count(*) filter (where ${billingAccounts.state} = 'past_due')::int`,
      trial: sql<number>`count(*) filter (where ${billingAccounts.state} = 'trial' and ${billingAccounts.trialUntil} > now())::int`,
      mrrCents: sql<number>`round(coalesce(sum(coalesce(${billingAccounts.recurringSnapshotCents}, ${billingAccounts.monthlySnapshotCents})::numeric /
        ${billingAccounts.cycleMonths}) filter (where ${billingAccounts.state} = 'active'), 0))::bigint`.mapWith(Number),
    }).from(billingAccounts),
    db().select({
      dayCents: sql<number>`coalesce(sum(${financialAudit.amountCents}) filter (where ${financialAudit.occurredAt} >=
        (date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')), 0)`.mapWith(Number),
      monthCents: sql<number>`coalesce(sum(${financialAudit.amountCents}) filter (where ${financialAudit.occurredAt} >= ${monthStart}), 0)`.mapWith(Number),
      yearCents: sql<number>`coalesce(sum(${financialAudit.amountCents}) filter (where ${financialAudit.occurredAt} >=
        (date_trunc('year', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')), 0)`.mapWith(Number),
    }).from(financialAudit).where(eq(financialAudit.action, "billing.provider_amount_changed")),
    db().select({
      monthCents: sql<number>`coalesce(sum(${platformOperatingCosts.amountCents}) filter (where ${platformOperatingCosts.createdAt} >= ${monthStart}),0)`.mapWith(Number),
    }).from(platformOperatingCosts),
    db().select({
      expectedCents: sql<number>`coalesce(sum(${orderPayments.commissionCents}) filter (where ${orderPayments.confirmedAt} >= ${monthStart}
        and ${orders.financialStatus} = 'approved' and ${orders.operationalStatus} <> 'awaiting_payment'),0)`.mapWith(Number),
    }).from(orderPayments).innerJoin(orders, eq(orderPayments.orderId, orders.id)),
  ]);
  return {
    restaurants: restaurants[0].count, users: accountUsers[0].count,
    ...contracts[0], ...revenue[0], operatingMonthCents: costs[0].monthCents,
    expectedCommissionMonthCents: commissions[0].expectedCents,
    estimatedMonthCents: revenue[0].monthCents + commissions[0].expectedCents - costs[0].monthCents,
  };
}

export const platformReportLabels = {
  restaurants: "Restaurantes cadastrados",
  users: "Usuários cadastrados",
  active: "Assinaturas ativas de teste",
  overdue: "Assinaturas de teste pendentes ou pausadas",
  trial: "Períodos experimentais vigentes",
  mrrCents: "Receita mensal recorrente de teste estimada",
  dayCents: "Receita de assinatura de teste registrada hoje",
  monthCents: "Receita de assinatura de teste registrada no mês",
  yearCents: "Receita de assinatura de teste registrada no ano",
  operatingMonthCents: "Custos operacionais lançados no mês",
  expectedCommissionMonthCents: "Comissões de teste previstas no mês",
  estimatedMonthCents: "Saldo estimado do mês",
} as const;
