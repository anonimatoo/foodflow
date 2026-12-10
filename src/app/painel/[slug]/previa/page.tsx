import Link from "next/link";
import { notFound } from "next/navigation";
import { mayEditMenu, restaurantAccess } from "@/lib/access";
import { listCategories, presentProducts } from "@/lib/catalog";
import { listProducts, restaurantSettings } from "@/lib/menu";
import { requireUser } from "@/lib/session";
import { MenuCart } from "../../../cart";
import { RestaurantBrand } from "../../../restaurant-brand";

export default async function Preview({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await restaurantAccess(await requireUser(), slug);
  if (!access || !mayEditMenu(access.role)) notFound();
  const [products, categories, settings] = await Promise.all([
    listProducts(access.tenant.id), listCategories(access.tenant.id), restaurantSettings(access.tenant.id),
  ]);
  return <section className="menu">
    <Link href={`/painel/${slug}`}>Voltar ao painel</Link>
    <h1>Prévia do catálogo</h1><p>Esta prévia inclui os produtos que ainda estão em rascunho.</p>
    <RestaurantBrand name={access.tenant.tradeName} settings={settings} menu />
    <MenuCart slug={slug} products={presentProducts(products)} categories={categories} preview />
  </section>;
}
