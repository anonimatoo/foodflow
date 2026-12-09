import { randomUUID } from "node:crypto";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { mayEditMenu, restaurantAccess } from "@/lib/access";
import { db } from "@/lib/db";
import { recipePortionCost } from "@/lib/ingredient-stock";
import { formatPrice } from "@/lib/money";
import { ingredientMovements, ingredients, orderIngredientUsage, orders, products, recipeIngredients, recipes } from "@/lib/schema";
import { requireUser } from "@/lib/session";
import { StockForm } from "./forms";

const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const movementLabels = { purchase: "Compra", consumption: "Consumo", waste: "Desperdício" };
const quantity = (value: number, unit: string) => `${decimal.format(value / 1000)} ${unit}`;

export default async function StockPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await restaurantAccess(await requireUser(), slug);
  if (!access || !mayEditMenu(access.role)) notFound();
  const tenant = access.tenant.id;
  const [stock, catalog, lines, movement, byOrder] = await Promise.all([
    db().select().from(ingredients).where(eq(ingredients.tenantId, tenant)).orderBy(ingredients.name),
    db().select({ id: products.id, name: products.name }).from(products).where(eq(products.tenantId, tenant)).orderBy(products.name),
    db().select({ productId: recipes.productId, portions: recipes.portions, ingredient: ingredients.name, unit: ingredients.unit,
      quantity: recipeIngredients.quantity, costCents: ingredients.costCents, costQuantity: ingredients.costQuantity })
      .from(recipes).innerJoin(recipeIngredients, and(eq(recipes.tenantId, recipeIngredients.tenantId), eq(recipes.productId, recipeIngredients.productId)))
      .innerJoin(ingredients, and(eq(ingredients.tenantId, recipeIngredients.tenantId), eq(ingredients.id, recipeIngredients.ingredientId)))
      .where(eq(recipes.tenantId, tenant)).orderBy(ingredients.name),
    db().select({ requestId: ingredientMovements.requestId, at: ingredientMovements.createdAt, kind: ingredientMovements.kind,
      amount: ingredientMovements.quantity, costCents: ingredientMovements.costCents, name: ingredients.name, unit: ingredients.unit })
      .from(ingredientMovements).innerJoin(ingredients, and(eq(ingredients.tenantId, ingredientMovements.tenantId),
        eq(ingredients.id, ingredientMovements.ingredientId))).where(eq(ingredientMovements.tenantId, tenant))
      .orderBy(desc(ingredientMovements.createdAt)).limit(50),
    db().select({ orderId: orders.id, number: orders.number, name: ingredients.name, ingredientId: ingredients.id,
      unit: ingredients.unit, amount: orderIngredientUsage.quantity, at: orderIngredientUsage.consumedAt })
      .from(orderIngredientUsage).innerJoin(ingredients, and(eq(ingredients.tenantId, orderIngredientUsage.tenantId),
        eq(ingredients.id, orderIngredientUsage.ingredientId)))
      .innerJoin(orders, and(eq(orders.tenantId, orderIngredientUsage.tenantId), eq(orders.id, orderIngredientUsage.orderId)))
      .where(and(eq(orderIngredientUsage.tenantId, tenant), isNotNull(orderIngredientUsage.consumedAt)))
      .orderBy(desc(orderIngredientUsage.consumedAt)).limit(30),
  ]);
  const options = stock.map(({ id, name, unit }) => ({ id, name: `${name} (${unit})` }));

  return <section className="menu">
    <div className="heading"><h1>Estoque e fichas técnicas</h1><Link href={`/painel/${slug}`}>Voltar ao painel</Link></div>
    <div className="menu-grid">
      <section className="panel"><h2>Novo ingrediente</h2><StockForm slug={slug} operation="create" /></section>
      {stock.length > 0 && <section className="panel"><h2>Movimento de ingrediente</h2>
        <StockForm slug={slug} operation="move" requestId={randomUUID()} ingredients={options} /></section>}
      {stock.length > 0 && catalog.length > 0 && <section className="panel"><h2>Ficha técnica do produto</h2>
        <StockForm slug={slug} operation="recipe" ingredients={options} products={catalog} /></section>}
    </div>
    <section className="panel"><div className="heading"><h2>Saldos</h2>
      <a href={`/painel/${slug}/estoque.csv`}>Exportar estoque CSV</a></div>
      {!stock.length && <p>Nenhum ingrediente cadastrado.</p>}
      <ul>{stock.map((item) => <li key={item.id}>
        <strong>{item.name}</strong> · {quantity(item.balance, item.unit)} · Mínimo {quantity(item.minimum, item.unit)}
        {item.balance < item.minimum && <span className="error"> · Abaixo do mínimo</span>}
      </li>)}</ul>
    </section>
    <section className="panel"><h2>Custos das fichas</h2>
      <p>Estimativas pelo custo da última compra registrada de cada ingrediente.</p>
      {catalog.map((product) => {
        const recipe = lines.filter((line) => line.productId === product.id);
        if (!recipe.length) return null;
        const portions = recipe[0].portions;
        const cost = recipePortionCost(recipe, portions);
        return <details key={product.id}>
          <summary>{product.name} · {portions} porções · {cost === undefined ? "Compra pendente para calcular custo" : `${formatPrice(cost)} por porção`}</summary>
          <Link href={`/painel/${slug}/rentabilidade?produto=${product.id}`}>Simular margem com esta ficha</Link>
          <ul>{recipe.map((line, index) => <li key={index}>{line.ingredient} · {quantity(line.quantity, line.unit)}</li>)}</ul>
        </details>;
      })}
    </section>
    <section className="panel"><h2>Baixas por pedido</h2>
      {byOrder.length ? <ul>{byOrder.map((entry) => <li key={`${entry.orderId}-${entry.ingredientId}`}>
        {entry.at && date.format(entry.at)} · Pedido #{entry.number} · {entry.name} · {quantity(entry.amount, entry.unit)}
      </li>)}</ul> : <p>Nenhuma baixa registrada por pedido.</p>}
    </section>
    <section className="panel"><h2>Histórico recente</h2>
      <ul>{movement.map((event) => <li key={event.requestId}>
        {date.format(event.at)} · {movementLabels[event.kind]} · {event.name} · {quantity(event.amount, event.unit)}
        {event.costCents !== null && ` · ${formatPrice(event.costCents)}`}
      </li>)}</ul>
    </section>
  </section>;
}
