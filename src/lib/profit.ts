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


export function priceForTargetMargin(input: ProfitInput, targetBps: number) {
  const result = simulateContribution(input);
  const sumRates = input.paymentBps + input.taxBps + input.commissionBps;
  if (!result || !Number.isSafeInteger(targetBps) || targetBps < 0 || sumRates + targetBps >= 10_000) return;
  const net = Math.ceil(result.unitCostCents * 10_000 / (10_000 - sumRates - targetBps));
  // A one-cent cushion accounts for the upward rounding of transaction costs.
  const suggested = input.discountCents + Math.ceil((result.unitCostCents + 1) * 10_000 / (10_000 - sumRates - targetBps));
  return Math.ceil(net * sumRates / 10_000) + result.unitCostCents <= net * (10_000 - targetBps) / 10_000
    ? input.discountCents + net : suggested;
}
