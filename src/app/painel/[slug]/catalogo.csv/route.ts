import { notFound } from "next/navigation";
import { mayEditMenu, restaurantAccess } from "@/lib/access";
import { exportCatalogCsv } from "@/lib/catalog-csv";
import { listProducts } from "@/lib/menu";
import { requireUser } from "@/lib/session";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await restaurantAccess(await requireUser(), slug);
  if (!access || !mayEditMenu(access.role)) notFound();
  const empty = new URL(request.url).searchParams.has("modelo");
  return new Response(exportCatalogCsv(empty ? [] : await listProducts(access.tenant.id)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="cardapio.csv"',
      "Cache-Control": "private, no-store",
    },
  });
}
