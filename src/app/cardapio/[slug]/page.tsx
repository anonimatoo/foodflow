import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatPrice, listProducts } from "@/lib/menu";
import { tenants } from "@/lib/schema";

export const dynamic = "force-dynamic";

export default async function PublicMenu({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [tenant] = await db().select().from(tenants).where(eq(tenants.slug, slug));
  if (!tenant) notFound();
  const products = await listProducts(tenant.id);
  return <section className="menu">
    <div className="menu-heading"><h1>{tenant.tradeName}</h1><p>Cardápio</p></div>
    {products.length ? <ul className="menu-grid">{products.map((product) => <li className="panel menu-item" key={product.id}>
      {product.imageUrl && (
        // Photos use restaurant-provided HTTPS URLs. The server never downloads them.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={product.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
      )}
      <div><h2>{product.name}</h2><p>{product.description}</p><strong>{formatPrice(product.priceCents)}</strong></div>
    </li>)}</ul> : <p>O restaurante ainda não publicou produtos.</p>}
    <footer>{tenant.legalName} · CNPJ {tenant.cnpj.replace(/^(..)(...)(...)(....)(..)$/, "$1.$2.$3/$4-$5")}</footer>
  </section>;
}
