import { and, eq } from "drizzle-orm";
import { db } from "./db";
import { ingredientMovements, ingredients, products, recipeIngredients, recipes } from "./schema";

export type IngredientMovement = {
  requestId: string;
  ingredientId: string;
  kind: "purchase" | "consumption" | "waste";
  quantity: number;
  costCents: number | null;
};

export function ingredientQuantity(value: string) {
  const parts = /^(\d{1,6})(?:[.,](\d{1,3}))?$/.exec(value.trim());
  return parts ? Number(parts[1]) * 1000 + Number((parts[2] ?? "").padEnd(3, "0")) : NaN;
}

function gcd(first: bigint, second: bigint) {
  while (second) [first, second] = [second, first % second];
  return first;
}

export function recipePortionCost(lines: { quantity: number; costCents: number | null; costQuantity: number | null }[], portions: number) {
  if (!lines.length || !Number.isSafeInteger(portions) || portions < 1) return;
  let numerator = 0n;
  let denominator = 1n;
  for (const line of lines) {
    if (line.costCents === null || !line.costQuantity) return;
    const divisor = BigInt(line.costQuantity);
    const factor = gcd(denominator, divisor);
    numerator = numerator * (divisor / factor) + BigInt(line.costCents) * BigInt(line.quantity) * (denominator / factor);
    denominator *= divisor / factor;
    const common = gcd(numerator, denominator);
    numerator /= common;
    denominator /= common;
  }
  const divisor = denominator * BigInt(portions);
  return Number((numerator + divisor - 1n) / divisor);
}

export async function moveIngredient(tenantId: string, actorId: string, movement: IngredientMovement) {
  return db().transaction(async (tx) => {
    const [ingredient] = await tx.select().from(ingredients)
      .where(and(eq(ingredients.tenantId, tenantId), eq(ingredients.id, movement.ingredientId))).for("update");
    if (!ingredient) return "unavailable";
    const changedBy = movement.kind === "purchase" ? movement.quantity : -movement.quantity;
    const balance = ingredient.balance + changedBy;
    const [entry] = await tx.insert(ingredientMovements).values({ ...movement, tenantId, actorId }).onConflictDoNothing()
      .returning({ requestId: ingredientMovements.requestId });
    if (!entry) {
      const [prior] = await tx.select().from(ingredientMovements)
        .where(and(eq(ingredientMovements.tenantId, tenantId), eq(ingredientMovements.requestId, movement.requestId)));
      return prior?.ingredientId === movement.ingredientId && prior.quantity === movement.quantity &&
        prior.kind === movement.kind && prior.costCents === movement.costCents ? "duplicate" : "conflict";
    }
    if (balance < 0 || balance > 2_000_000_000) {
      await tx.delete(ingredientMovements).where(and(eq(ingredientMovements.tenantId, tenantId),
        eq(ingredientMovements.requestId, movement.requestId)));
      return "balance";
    }
    await tx.update(ingredients).set({ balance, ...(movement.kind === "purchase"
      ? { costQuantity: movement.quantity, costCents: movement.costCents } : {}) })
      .where(and(eq(ingredients.tenantId, tenantId), eq(ingredients.id, movement.ingredientId)));
    return "recorded";
  });
}

export async function saveRecipeLine(tenantId: string, input: { productId: string; ingredientId: string; portions: number; quantity: number }) {
  const { productId, ingredientId, portions, quantity } = input;
  return db().transaction(async (tx) => {
    const [product] = await tx.select({ id: products.id }).from(products)
      .where(and(eq(products.tenantId, tenantId), eq(products.id, productId))).for("update");
    const [ingredient] = await tx.select({ id: ingredients.id }).from(ingredients)
      .where(and(eq(ingredients.tenantId, tenantId), eq(ingredients.id, ingredientId)));
    if (!product || !ingredient) return false;
    await tx.insert(recipes).values({ tenantId, productId, portions })
      .onConflictDoUpdate({ target: [recipes.tenantId, recipes.productId], set: { portions } });
    const line = and(eq(recipeIngredients.tenantId, tenantId), eq(recipeIngredients.productId, productId),
      eq(recipeIngredients.ingredientId, ingredientId));
    if (quantity === 0) await tx.delete(recipeIngredients).where(line);
    else await tx.insert(recipeIngredients).values({ tenantId, productId, ingredientId, quantity })
      .onConflictDoUpdate({ target: [recipeIngredients.tenantId, recipeIngredients.productId, recipeIngredients.ingredientId], set: { quantity } });
    return true;
  });
}
