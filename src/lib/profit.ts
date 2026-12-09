export type ProfitInput = {
  priceCents: number;
  discountCents: number;
  recipeCents: number;
  portions: number;
  packagingCents: number;
  fixedFeeCents: number;
  paymentBps: number;
  taxBps: number;
  commissionBps: number;
};

export function simulateContribution(input: ProfitInput) {
  const { portions, priceCents, discountCents, recipeCents, packagingCents, fixedFeeCents, paymentBps, taxBps, commissionBps } = input;
  const rate = paymentBps + taxBps + commissionBps;
  if (Object.values(input).some((value) => !Number.isSafeInteger(value) || value < 0 || value > 100_000_000) ||
      portions < 1 || discountCents > priceCents || rate >= 10_000) return;

  const netSaleCents = priceCents - discountCents;
  const ingredientCents = Math.ceil(recipeCents / portions);
  const unitCostCents = ingredientCents + packagingCents + fixedFeeCents;
  // Round combined percentage costs up to a cent so the suggested price covers the stated costs.
  const percentageCostCents = Math.ceil(netSaleCents * rate / 10_000);
  const contributionCents = netSaleCents - unitCostCents - percentageCostCents;
  return {
    netSaleCents, ingredientCents, unitCostCents, percentageCostCents, contributionCents,
    marginPercent: netSaleCents > 0 ? contributionCents * 100 / netSaleCents : null,
    breakEvenCents: discountCents + Math.ceil(unitCostCents * 10_000 / (10_000 - rate)),
  };
}
