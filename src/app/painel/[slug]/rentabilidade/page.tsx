import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { recipePortionCost } from "@/lib/ingredient-stock";
import { ingredients, products, recipeIngredients, recipes } from "@/lib/schema";
import Link from "next/link";
import { notFound } from "next/navigation";
import { restaurantAccess } from "@/lib/access";
import { requireUser } from "@/lib/session";
import { ProfitSimulator } from "./simulator";

export default async function ProfitPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ produto?: string }> }) {
  const { slug } = await params;
  const access = await restaurantAccess(await requireUser(), slug);
  if (access?.role !== "owner" && access?.role !== "manager") notFound();

  const parsed = z.uuid().safeParse((await searchParams).produto);
  const tenantId = access.tenant.id;
  const [product] = parsed.success ? await db().select({ name: products.name, priceCents: products.priceCents, portions: recipes.portions })
    .from(products).leftJoin(recipes, and(eq(recipes.tenantId, products.tenantId), eq(recipes.productId, products.id)))
    .where(and(eq(products.tenantId, tenantId), eq(products.id, parsed.data))) : [];
  if (parsed.success && !product) notFound();
  const lines = parsed.success && product?.portions ? await db().select({
    quantity: recipeIngredients.quantity, costCents: ingredients.costCents, costQuantity: ingredients.costQuantity,
  }).from(recipeIngredients).innerJoin(ingredients, and(eq(ingredients.tenantId, recipeIngredients.tenantId),
    eq(ingredients.id, recipeIngredients.ingredientId)))
    .where(and(eq(recipeIngredients.tenantId, tenantId), eq(recipeIngredients.productId, parsed.data))) : [];
  const recipeCents = recipePortionCost(lines, 1);

  return <section className="menu">
    <Link href={`/painel/${slug}`}>Voltar ao painel</Link>
    <h1>Simulador de rentabilidade</h1>
    <section className="panel">
      <p>Simule um produto em um canal de venda. A margem de contribuição cobre os custos informados por porção. Despesas gerais e lucro líquido ficam fora desse cálculo.</p>
      {product && <h2>{product.name}</h2>}
      {product?.portions && recipeCents === undefined && <p>Informe o custo da receita ou registre compras para os seus ingredientes.</p>}
      <ProfitSimulator key={parsed.success ? parsed.data : "blank"} priceCents={product?.priceCents}
        recipeCents={recipeCents} portions={product?.portions ?? undefined} />
    </section>
  </section>;
}
