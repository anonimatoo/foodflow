import Link from "next/link";
import { UserRound } from "lucide-react";
import { currentConsumer } from "@/lib/consumer-accounts";
import { accountFavorites } from "@/lib/consumer-data";
import type { CSSProperties } from "react";
import { menuThemeInput, menuThemeStyle } from "@/lib/menu-theme";
import { publicMenuPairs } from "@/lib/catalog-insights";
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
  const [products, settings, categories, bestSellers, pairs, customer] = await Promise.all([
    listProducts(tenant.id, true), restaurantSettings(tenant.id), listCategories(tenant.id), bestSellingProductIds(tenant.id),
    publicMenuPairs(tenant.id).catch(() => []), currentConsumer(tenant.id),
  ]);
  const favorites = customer ? (await accountFavorites(tenant.id, customer.id)).map(({ id }) => id) : undefined;
  const parsed = menuThemeInput.safeParse(settings?.menuTheme);
  const theme = parsed.success ? parsed.data : undefined;
  return <section className={`menu public-menu${theme ? " themed-menu" : ""}`} data-layout={theme?.layout}
    data-header={theme?.header} data-cart={theme?.cart} style={theme ? menuThemeStyle(theme) as CSSProperties : undefined}>
    <header className="public-menu-hero">
      <RestaurantBrand name={tenant.tradeName} settings={settings && theme ? { ...settings, brandColor: theme.primary, bannerUrl: theme.header === "compact" ? null : settings.bannerUrl } : settings} menu />
      <div className="public-menu-service">
        <StoreService settings={settings} />
        <Link className="button secondary" href={`/cardapio/${slug}/conta`}><UserRound size={17} aria-hidden />Minha conta</Link>
        <MenuShare slug={slug} origin={publishedAppOrigin()} name={tenant.tradeName} color={theme?.primary ?? settings?.brandColor} />
      </div>
    </header>
    {products.length
      ? <MenuCart slug={slug} products={presentProducts(products)} categories={categories} bestSellers={bestSellers} purchasedPairs={pairs} favorites={favorites} showHighlights={theme?.highlights ?? true} />
      : <div className="panel empty public-menu-empty"><Utensils size={30} aria-hidden /><h2>Cardápio em preparação</h2><p>O restaurante ainda não publicou produtos.</p></div>}
    <footer><small>Cardápio por FoodFlow Pro</small><br />{tenant.legalName} · CNPJ {tenant.cnpj.replace(/^(..)(...)(...)(....)(..)$/, "$1.$2.$3/$4-$5")}</footer>
  </section>;
}
