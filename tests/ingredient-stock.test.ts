import { expect, it } from "vitest";
import { ingredientQuantity, recipePortionCost } from "../src/lib/ingredient-stock";

it("representa unidades com até três casas sem arredondar a quantidade", () => {
  expect(ingredientQuantity("1,250")).toBe(1250);
  expect(ingredientQuantity("1.001")).toBe(1001);
  expect(ingredientQuantity("0.0001")).toBeNaN();
  expect(ingredientQuantity("-1")).toBeNaN();
});

it("arredonda apenas o custo final e mantém custo ausente explícito", () => {
  const oneThird = { quantity: 1, costCents: 1, costQuantity: 3 };
  const twoThirds = { ...oneThird, quantity: 2 };
  expect(recipePortionCost([oneThird, twoThirds], 1)).toBe(1);
  expect(recipePortionCost([{ quantity: 250, costCents: 1101, costQuantity: 1000 }], 2)).toBe(138);
  expect(recipePortionCost([{ ...oneThird, costCents: null, costQuantity: null }], 2)).toBeUndefined();
});
