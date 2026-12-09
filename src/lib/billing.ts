import { and, asc, eq, gte, lt, sql } from "drizzle-orm";
import { db } from "./db";
import { billingAccounts, billingPlans, orderPayments, orders } from "./schema";

export function estimatePlan(monthlyCents: number, orderFeeCents: number, orders: number) {
  return monthlyCents + orderFeeCents * orders;
}

export function cheapestPlan<T extends { key: string; monthlyCents: number; orderFeeCents: number }>(plans: T[], orderCount: number) {
  return [...plans].sort((left, right) =>
    estimatePlan(left.monthlyCents, left.orderFeeCents, orderCount) - estimatePlan(right.monthlyCents, right.orderFeeCents, orderCount) ||
    left.monthlyCents - right.monthlyCents || left.key.localeCompare(right.key),
  )[0];
}

export function brazilMonthPeriod(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en", { timeZone: "America/Sao_Paulo", year: "numeric", month: "numeric" }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  return { start: new Date(Date.UTC(year, month - 1, 1, 3)), end: new Date(Date.UTC(year, month, 1, 3)) };
}

export function listBillingPlans(activeOnly = true) {
  return db().select().from(billingPlans).where(activeOnly ? eq(billingPlans.active, true) : undefined)
    .orderBy(asc(billingPlans.monthlyCents), asc(billingPlans.key));
}

export async function readTenantBilling(tenantId: string, now = new Date()) {
  const period = brazilMonthPeriod(now);
  const [contracts, usage, plans] = await Promise.all([
    db().select({ account: billingAccounts, plan: billingPlans }).from(billingAccounts)
      .innerJoin(billingPlans, eq(billingPlans.key, billingAccounts.planKey)).where(eq(billingAccounts.tenantId, tenantId)),
    db().select({ paid: sql<number>`count(*)::integer`, expectedCommission: sql<number>`coalesce(sum(${orderPayments.commissionCents}),0)::bigint`.mapWith(Number) })
      .from(orderPayments).innerJoin(orders, and(eq(orders.tenantId, orderPayments.tenantId), eq(orders.id, orderPayments.orderId)))
      .where(and(eq(orders.tenantId, tenantId), eq(orders.financialStatus, "approved"),
        gte(orderPayments.confirmedAt, period.start), lt(orderPayments.confirmedAt, period.end))),
    listBillingPlans(),
  ]);
  const count = usage[0].paid;
  const days = Math.max(1, (now.getTime() - period.start.getTime()) / 86400000);
  const projected = Math.max(count, Math.round(count * (period.end.getTime() - period.start.getTime()) / 86400000 / days));
  const recommendation = cheapestPlan(plans, projected);
  return { contract: contracts[0], orderCount: count, commissionCents: usage[0].expectedCommission, projected, recommendation, plans };
}

type Reader = Pick<ReturnType<typeof db>, "select">;

export async function activeBillingCommission(tenantId: string, totalCents: number, reader: Reader = db()) {
  const [record] = await reader.select({ account: billingAccounts, plan: billingPlans }).from(billingAccounts)
    .innerJoin(billingPlans, eq(billingPlans.key, billingAccounts.planKey)).where(eq(billingAccounts.tenantId, tenantId));
  if (!record) return undefined;
  const { account, plan } = record;
  if (account.state !== "active") return 0;
  if (account.overrideKind === "percent" && account.overrideAmount !== null) {
    return Math.min(totalCents - 1, Number(BigInt(totalCents) * BigInt(account.overrideAmount) / 10000n));
  }
  return Math.max(0, Math.min(totalCents - 1, account.overrideAmount ?? account.orderFeeSnapshotCents ?? plan.orderFeeCents));
}
