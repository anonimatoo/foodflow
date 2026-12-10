import { bestSellingProductIds, listCategories, presentProducts } from "@/lib/catalog";
import { publishedAppOrigin } from "@/lib/app-origin";
import { Utensils } from "lucide-react";
import { MenuShare } from "../../menu-share";
import { StoreService } from "../../store-service";
import { notFound } from "next/navigation";
import { listProducts, publicRestaurant, restaurantSettings } from "@/lib/menu";
import { RestaurantBrand } from "../../restaurant-brand";
import { MenuCart } from "../../cart";

export const dynamic = "force-dynamic";

export default async function PublicMenu({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await publicRestaurant(slug);
  if (!tenant) notFound();
  const [products, settings, categories, bestSellers] = await Promise.all([listProducts(tenant.id, true), restaurantSettings(tenant.id), listCategories(tenant.id), bestSellingProductIds(tenant.id)]);
  return <section className="menu public-menu">
    <header className="public-menu-hero">
      <RestaurantBrand name={tenant.tradeName} settings={settings} menu />
      <div className="public-menu-service">
        <StoreService settings={settings} />
        <MenuShare slug={slug} origin={publishedAppOrigin()} name={tenant.tradeName} color={settings?.brandColor} />
      </div>
    </header>
    {products.length
      ? <MenuCart slug={slug} products={presentProducts(products)} categories={categories} bestSellers={bestSellers} />
      : <div className="panel empty public-menu-empty"><Utensils size={30} aria-hidden /><h2>Cardápio em preparação</h2><p>O restaurante ainda não publicou produtos.</p></div>}
    <footer>{tenant.legalName} · CNPJ {tenant.cnpj.replace(/^(..)(...)(...)(....)(..)$/, "$1.$2.$3/$4-$5")}</footer>
  </section>;
}
