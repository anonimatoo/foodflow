import Link from "next/link";
import { notFound } from "next/navigation";
import { restaurantAccess } from "@/lib/access";
import { kitchenOrders, mayUseKitchen } from "@/lib/kitchen";
import { mayPrintKitchenTicket } from "@/lib/print-tickets";
import { requireUser } from "@/lib/session";
import { KitchenBoard } from "./board";

export default async function KitchenPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await restaurantAccess(await requireUser(), slug);
  if (!access || !mayUseKitchen(access.role)) notFound();
  const orders = await kitchenOrders(access.tenant.id, access.role);
  return <section className="menu">
    <Link href={`/painel/${slug}`}>Voltar ao painel</Link>
    <h1>Cozinha · {access.tenant.tradeName}</h1>
    <KitchenBoard slug={slug} orders={orders} canPrint={mayPrintKitchenTicket(access.role)} />
  </section>;
}
