import Link from "next/link";
import { notFound } from "next/navigation";
import { Package, Plus } from "lucide-react";
import { mayEditMenu } from "@/lib/access";
import { listProducts } from "@/lib/menu";
import { listCategories } from "@/lib/catalog";
import { workspaceAccess } from "../workspace-access";
import { CatalogGrid } from "./catalog-grid";

export default async function CatalogPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await workspaceAccess(slug);
  if (!access || !mayEditMenu(access.role)) notFound();
  const [products, categories] = await Promise.all([listProducts(access.tenant.id), listCategories(access.tenant.id)]);
  const names = new Map(categories.map((category) => [category.id, category.name]));
  const base = `/painel/${slug}`;
  const now = new Date().getTime();
  return <>
    <header className="workspace-page-heading module-intro"><Package aria-hidden /><h1>Catálogo de produtos</h1>
      <div className="actions"><Link className="button" href={base + "/catalogo/novo"}><Plus size={17} aria-hidden />Novo produto</Link>
        <Link className="button secondary" href={base + "?secao=importar"}>Importar cardápio</Link>
        <a href={base + "/catalogo.csv"}>Exportar catálogo</a>
        <Link href={base + "?secao=catalogo#categorias"}>Gerenciar categorias</Link></div></header>
    <CatalogGrid base={base + "/catalogo"} products={products.map((item) => ({
      id: item.id, name: item.name, price: item.priceCents, active: item.isActive, featured: item.featured,
      stock: item.stock, image: item.photoUrls[0] ?? item.imageUrl, category: names.get(item.categoryId ?? "") ?? "Sem categoria",
      promo: item.promotionalPriceCents !== null && item.promoStartsAt !== null && item.promoEndsAt !== null &&
        item.promoStartsAt.getTime() <= now && item.promoEndsAt.getTime() > now,
    }))} />
  </>;
}
