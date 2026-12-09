import { notFound } from "next/navigation";
import { listProducts, publicRestaurant, restaurantSettings } from "@/lib/menu";
import { RestaurantBrand } from "../../restaurant-brand";
import { MenuCart } from "../../cart";

export const dynamic = "force-dynamic";

export default async function PublicMenu({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await publicRestaurant(slug);
  if (!tenant) notFound();
  const [products, settings] = await Promise.all([listProducts(tenant.id), restaurantSettings(tenant.id)]);
  return <section className="menu">
    <RestaurantBrand name={tenant.tradeName} settings={settings} menu />
    {products.length
      ? <MenuCart slug={slug} products={products.map(({ id, name, description, priceCents, imageUrl }) => ({ id, name, description, priceCents, imageUrl }))} />
      : <p>O restaurante ainda não publicou produtos.</p>}
    <footer>{tenant.legalName} · CNPJ {tenant.cnpj.replace(/^(..)(...)(...)(....)(..)$/, "$1.$2.$3/$4-$5")}</footer>
  </section>;
}
