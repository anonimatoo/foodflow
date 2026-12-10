import { and, eq, sql } from "drizzle-orm";
import { db } from "./db";
import { recipePortionCost } from "./ingredient-stock";
import { ingredients, recipeIngredients, recipes } from "./schema";

export async function catalogIngredientCosts(tenantId: string) {
  const rows = await db().select({
    productId: recipes.productId, portions: recipes.portions, quantity: recipeIngredients.quantity,
    costCents: ingredients.costCents, costQuantity: ingredients.costQuantity,
  }).from(recipes).innerJoin(recipeIngredients, and(eq(recipeIngredients.tenantId, recipes.tenantId),
    eq(recipeIngredients.productId, recipes.productId))).innerJoin(ingredients, and(
    eq(ingredients.tenantId, recipeIngredients.tenantId), eq(ingredients.id, recipeIngredients.ingredientId),
  )).where(eq(recipes.tenantId, tenantId));
  return new Map([...Map.groupBy(rows, (row) => row.productId)].map(([id, lines]) => [id, recipePortionCost(lines, lines[0].portions)]));
}

export async function catalogSalesInsights(tenantId: string) {
  const monthlyItems = sql`
    select item.order_id, item.product_id, item.quantity, product.name, product.category_id
    from order_items item
    join orders o on o.tenant_id = item.tenant_id and o.id = item.order_id
    join order_payments payment on payment.tenant_id = o.tenant_id and payment.order_id = o.id
    join products product on product.tenant_id = item.tenant_id and product.id = item.product_id
    where item.tenant_id = ${tenantId} and o.financial_status = 'approved'
      and payment.confirmed_at >= (date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')
  `;
  const [categories, pairs] = await Promise.all([
    db().execute<{ name: string; units: string }>(sql`
      with items as (${monthlyItems})
      select coalesce(category.name, 'Sem categoria') as name, sum(items.quantity) as units
      from items left join menu_categories category on category.tenant_id = ${tenantId} and category.id = items.category_id
      group by category.id, category.name order by units desc, name asc limit 6
    `),
    db().execute<{ first: string; second: string; orders: string }>(sql`
      with items as (${monthlyItems})
      select first.name as first, second.name as second, count(*) as orders
      from items first join items second on first.order_id = second.order_id and first.product_id < second.product_id
      group by first.product_id, first.name, second.product_id, second.name
      having count(*) >= 2 order by orders desc, first.name asc, second.name asc limit 3
    `),
  ]);
  return { categories: categories.rows, pairs: pairs.rows };
}

/** Public menu suggestions use aggregate co-purchases among the latest 200 confirmed orders. */
export async function publicMenuPairs(tenantId: string) {
  const { rows } = await db().execute<{ first: string; second: string; support: number }>(sql`
    with recent as (
      select payment.order_id
      from order_payments payment
      join orders o on o.tenant_id = payment.tenant_id and o.id = payment.order_id
      where payment.tenant_id = ${tenantId} and o.financial_status = 'approved'
        and o.operational_status in ('confirmed', 'preparing', 'ready', 'awaiting_pickup', 'out_for_delivery', 'delivered', 'completed')
        and payment.confirmed_at >= now() - interval '90 days'
      order by payment.confirmed_at desc, payment.order_id
      limit 200
    ), items as (
      select item.order_id, item.product_id
      from recent
      join order_items item on item.tenant_id = ${tenantId} and item.order_id = recent.order_id
      join products product on product.tenant_id = item.tenant_id and product.id = item.product_id
      where product.is_active and not product.import_withdrawn and (product.stock is null or product.stock > 0)
    )
    select first.product_id as first, second.product_id as second, count(*)::int as support
    from items first join items second on first.order_id = second.order_id and first.product_id < second.product_id
    group by first.product_id, second.product_id
    having count(*) >= 2
    order by support desc, first.product_id, second.product_id
    limit 48
  `);
  return rows;
}
