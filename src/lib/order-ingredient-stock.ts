import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { db } from "./db";
import { ingredients, orderIngredientUsage, recipeIngredients, recipes } from "./schema";

type Transaction = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];

export async function snapshotOrderIngredients(tx: Transaction, tenantId: string, orderId: string,
  items: { productId: string; quantity: number }[]) {
  const quantities = new Map(items.map(({ productId, quantity }) => [productId, quantity]));
  const lines = await tx.select({ productId: recipes.productId, ingredientId: recipeIngredients.ingredientId,
    quantity: recipeIngredients.quantity, portions: recipes.portions })
    .from(recipes).innerJoin(recipeIngredients, and(eq(recipes.tenantId, recipeIngredients.tenantId),
      eq(recipes.productId, recipeIngredients.productId)))
    .where(and(eq(recipes.tenantId, tenantId), inArray(recipes.productId, [...quantities.keys()])));
  const totals = new Map<string, number>();
  for (const line of lines) {
    const quantity = Math.ceil(line.quantity * quantities.get(line.productId)! / line.portions);
    totals.set(line.ingredientId, (totals.get(line.ingredientId) ?? 0) + quantity);
  }
  if (totals.size) await tx.insert(orderIngredientUsage).values([...totals].map(([ingredientId, quantity]) =>
    ({ tenantId, orderId, ingredientId, quantity })));
}

// The caller holds the order lock. Lock ingredient rows in a consistent order before making any deductions.
export async function consumeOrderIngredients(tx: Transaction, tenantId: string, orderId: string) {
  const scope = and(eq(orderIngredientUsage.tenantId, tenantId), eq(orderIngredientUsage.orderId, orderId),
    isNull(orderIngredientUsage.consumedAt));
  const usage = await tx.select().from(orderIngredientUsage).where(scope);
  if (!usage.length) return true;
  const balances = await tx.select({ id: ingredients.id, balance: ingredients.balance }).from(ingredients)
    .where(and(eq(ingredients.tenantId, tenantId), inArray(ingredients.id, usage.map((item) => item.ingredientId))))
    .orderBy(asc(ingredients.id)).for("update");
  const available = new Map(balances.map(({ id, balance }) => [id, balance]));
  if (usage.some((item) => (available.get(item.ingredientId) ?? 0) < item.quantity)) return false;
  for (const item of usage) {
    await tx.update(ingredients).set({ balance: sql`${ingredients.balance} - ${item.quantity}` })
      .where(and(eq(ingredients.tenantId, tenantId), eq(ingredients.id, item.ingredientId)));
  }
  await tx.update(orderIngredientUsage).set({ consumedAt: new Date() }).where(scope);
  return true;
}
