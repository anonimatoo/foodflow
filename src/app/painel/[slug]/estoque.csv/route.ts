import { stringify } from "csv-stringify/sync";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { mayEditMenu, restaurantAccess } from "@/lib/access";
import { db } from "@/lib/db";
import { ingredients } from "@/lib/schema";
import { requireUser } from "@/lib/session";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await restaurantAccess(await requireUser(), slug);
  if (!access || !mayEditMenu(access.role)) notFound();
  const stock = await db().select({ name: ingredients.name, unit: ingredients.unit, balance: ingredients.balance,
    minimum: ingredients.minimum, cost: ingredients.costCents, costQuantity: ingredients.costQuantity })
    .from(ingredients).where(eq(ingredients.tenantId, access.tenant.id)).orderBy(ingredients.name);
  const decimal = (value: number, divisor: number, places: number) => (value / divisor).toFixed(places).replace(".", ",");
  const csv = stringify([
    ["ingrediente", "unidade", "saldo", "mínimo", "abaixo do mínimo", "custo da última compra (BRL)", "quantidade da última compra"],
    ...stock.map((row) => [row.name, row.unit, decimal(row.balance, 1000, 3), decimal(row.minimum, 1000, 3),
      row.balance < row.minimum ? "sim" : "não", row.cost === null ? "" : decimal(row.cost, 100, 2),
      row.costQuantity === null ? "" : decimal(row.costQuantity, 1000, 3)]),
  ], { bom: true, delimiter: ";", escape_formulas: true });
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="estoque.csv"', "Cache-Control": "private, no-store" } });
}
