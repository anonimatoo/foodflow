import { publishedAppOrigin } from "@/lib/app-origin";
import { cartRecoveryKey } from "@/lib/cart-recovery";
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
  const pixEnabled = sandboxPixConfigured();
  const cardEnabled = sandboxCardConfigured();
  const [settings, seller] = await Promise.all([
    restaurantSettings(restaurant.id), pixEnabled || cardEnabled ? sellerConnection(restaurant.id) : undefined,
  ]);
  return <section className="panel auth">
    <RestaurantBrand name={restaurant.tradeName} settings={settings} />
    {settings?.bannerUrl && (
      // eslint-disable-next-line @next/next/no-img-element
      <img className="restaurant-banner" src={settings.bannerUrl} alt="" referrerPolicy="no-referrer" />
    )}
    <h1>Revisar carrinho</h1>
    <Review slug={restaurant.slug} recovery={Boolean(cartRecoveryKey())} origin={publishedAppOrigin()} pix={Boolean(seller && settings?.preparationMinutes && pixEnabled)}
      card={Boolean(seller?.publicKey && settings?.preparationMinutes && cardEnabled)}
      deliveryFee={settings?.deliveryFeeCents ?? null} minimum={settings?.minimumCents ?? 0}
      preparationMinutes={settings?.preparationMinutes ?? null} requestId={randomUUID()}
    />
    {settings?.businessAddress && <p>Endereço do restaurante: {settings.businessAddress}</p>}
    {settings?.cancellationPolicy && <p>Política de cancelamento: {settings.cancellationPolicy}</p>}
    <footer>{restaurant.legalName} · CNPJ {restaurant.cnpj.replace(/^(..)(...)(...)(....)(..)$/, "$1.$2.$3/$4-$5")}</footer>
  </section>;
}
