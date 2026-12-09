import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, PackageOpen } from "lucide-react";
import { mayEditMenu, restaurantAccess } from "@/lib/access";
import { formatPrice, listProducts } from "@/lib/menu";
import { requireUser } from "@/lib/session";
import { ProductForm } from "../../forms";

export default async function RestaurantPanel({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await restaurantAccess(await requireUser(), slug);
  if (!access) notFound();

  const products = await listProducts(access.tenant.id);
  return <>
    <section className="heading restaurant-heading">
      <div><Link href="/painel">Meus restaurantes</Link><h1>{access.tenant.tradeName}</h1></div>
      <Link className="button secondary" href={`/cardapio/${slug}`}>Ver cardápio <ExternalLink size={16} aria-hidden /></Link>
    </section>
    <div className="panel-grid">
      <section className="panel"><h2>Produtos</h2>
        {products.length ? <ul className="product-list">{products.map((product) =>
          <li key={product.id}><span>{product.name}</span><strong>{formatPrice(product.priceCents)}</strong></li>)}</ul>
          : <div className="empty"><PackageOpen size={30} aria-hidden /><p>Nenhum produto cadastrado.</p></div>}
      </section>
      {mayEditMenu(access.role) && <section className="panel"><h2>Novo produto</h2><ProductForm slug={slug} /></section>}
    </div>
  </>;
}
