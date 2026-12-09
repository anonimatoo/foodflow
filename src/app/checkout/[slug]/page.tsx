import { notFound } from "next/navigation";
import { publicRestaurant, restaurantSettings } from "@/lib/menu";
import { RestaurantBrand } from "../../restaurant-brand";
import { Review } from "./review";

export const dynamic = "force-dynamic";

export default async function Checkout({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const restaurant = await publicRestaurant(slug);
  if (!restaurant) notFound();
  const settings = await restaurantSettings(restaurant.id);
  return <section className="panel auth">
    <RestaurantBrand name={restaurant.tradeName} settings={settings} />
    <h1>Revisar carrinho</h1>
    <Review slug={restaurant.slug} />
    <footer>{restaurant.legalName} · CNPJ {restaurant.cnpj.replace(/^(..)(...)(...)(....)(..)$/, "$1.$2.$3/$4-$5")}</footer>
  </section>;
}
