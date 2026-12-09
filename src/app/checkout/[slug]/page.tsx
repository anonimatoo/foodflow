import { randomUUID } from "node:crypto";
import { sandboxCardConfigured, sandboxPixConfigured, sellerConnection } from "@/lib/mercado-pago/payments";
import { notFound } from "next/navigation";
import { publicRestaurant, restaurantSettings } from "@/lib/menu";
import { RestaurantBrand } from "../../restaurant-brand";
import { Review } from "./review";

export const dynamic = "force-dynamic";

export default async function Checkout({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const restaurant = await publicRestaurant(slug);
  if (!restaurant) notFound();
  const [settings, seller] = await Promise.all([restaurantSettings(restaurant.id), sellerConnection(restaurant.id)]);
  return <section className="panel auth">
    <RestaurantBrand name={restaurant.tradeName} settings={settings} />
    <h1>Revisar carrinho</h1>
    <Review slug={restaurant.slug} pix={Boolean(seller && settings?.preparationMinutes && sandboxPixConfigured())}
      card={Boolean(seller?.publicKey && settings?.preparationMinutes && sandboxCardConfigured())}
      deliveryFee={settings?.deliveryFeeCents ?? null} minimum={settings?.minimumCents ?? 0}
      preparationMinutes={settings?.preparationMinutes ?? null} requestId={randomUUID()}
    />
    <footer>{restaurant.legalName} · CNPJ {restaurant.cnpj.replace(/^(..)(...)(...)(....)(..)$/, "$1.$2.$3/$4-$5")}</footer>
  </section>;
}
