import { expect, it } from "vitest";
import { simulateContribution } from "../src/lib/profit";

const meal = { priceCents: 1500, discountCents: 100, recipeCents: 1001, portions: 3,
  packagingCents: 200, fixedFeeCents: 50, paymentBps: 250, taxBps: 500, commissionBps: 1250 };

it("divide o custo por porção, aplica percentuais após desconto e estima o mínimo", () => {
  const result = simulateContribution(meal);
  expect(result).toMatchObject({ ingredientCents: 334, unitCostCents: 584, percentageCostCents: 280,
    contributionCents: 536, breakEvenCents: 830 });
  expect(simulateContribution({ ...meal, priceCents: result!.breakEvenCents })?.contributionCents).toBe(0);
  expect(simulateContribution({ ...meal, priceCents: result!.breakEvenCents - 1 })?.contributionCents).toBe(-1);
});

it("recusa valores ausentes, desconto acima do preço e taxas que impossibilitam o ponto de equilíbrio", () => {
  for (const invalid of [{ recipeCents: NaN }, { portions: 0 }, { discountCents: 2000 }, { taxBps: 10_000 }]) {
    expect(simulateContribution({ ...meal, ...invalid })).toBeUndefined();
  }
});
