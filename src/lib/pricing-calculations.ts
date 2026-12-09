export function estimatePlan(monthlyCents: number, orderFeeCents: number, orders: number) {
  return monthlyCents + orderFeeCents * orders;
}

export function cheapestPlan<T extends { key: string; monthlyCents: number; orderFeeCents: number }>(plans: T[], orderCount: number) {
  return [...plans].sort((left, right) =>
    estimatePlan(left.monthlyCents, left.orderFeeCents, orderCount) - estimatePlan(right.monthlyCents, right.orderFeeCents, orderCount) ||
    left.monthlyCents - right.monthlyCents || left.key.localeCompare(right.key),
  )[0];
}

export function estimateAnnual(annualCents: number | null, monthlyCents: number, orderFeeCents: number, monthlyOrders: number) {
  return (annualCents ?? monthlyCents * 12) + orderFeeCents * monthlyOrders * 12;
}
