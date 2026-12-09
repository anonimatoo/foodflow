import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { appOrigin } from "@/lib/app-origin";
import { restaurantAccess } from "@/lib/access";
import { db } from "@/lib/db";
import { formatPrice } from "@/lib/money";
import { orderPayments, orders } from "@/lib/schema";
import { requireUser } from "@/lib/session";
import { PaymentActions } from "./forms";

const labels = {
  awaiting_payment: "Aguardando pagamento", processing: "Em processamento", approved: "Aprovado",
  refused: "Recusado", expired: "Expirado", cancelled: "Cancelado",
  partially_refunded: "Reembolso parcial", refunded: "Reembolsado", disputed: "Em contestação",
};

function reminderLink(order: { id: string; checkout: typeof orders.$inferSelect.checkout; expiresAt: Date; financialStatus: string }) {
  const origin = appOrigin();
  if (!order.checkout?.whatsappReminder || order.expiresAt <= new Date() ||
      !["awaiting_payment", "processing"].includes(order.financialStatus) || !origin) return;
  const phone = order.checkout.phone.length <= 11 ? `55${order.checkout.phone}` : order.checkout.phone;
  if (!/^[1-9][0-9]{9,14}$/.test(phone)) return;
  try {
    const tracking = new URL(`/pedido/${order.id}`, origin);
    if (tracking.protocol !== "https:") return;
    const text = `Olá! Seu pagamento de teste ainda está pendente. Consulte os detalhes pelo link: ${tracking.href}`;
    return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
  } catch { return; }
}

export default async function Payments({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await restaurantAccess(await requireUser(), slug);
  if (access?.role !== "owner") notFound();
  const list = await db().select({
    id: orders.id, number: orders.number, financialStatus: orders.financialStatus, operationalStatus: orders.operationalStatus,
    checkout: orders.checkout, expiresAt: orders.expiresAt, total: orders.totalCents, providerId: orderPayments.providerPaymentId, method: orderPayments.method, commission: orderPayments.commissionCents, providerFee: orderPayments.providerFeeCents, providerNet: orderPayments.providerNetCents,
  }).from(orders).innerJoin(orderPayments, and(eq(orderPayments.orderId, orders.id), eq(orderPayments.tenantId, orders.tenantId)))
    .where(eq(orders.tenantId, access.tenant.id)).orderBy(desc(orders.number)).limit(50);
  return <section className="menu">
    <Link href={`/painel/${slug}`}>Voltar ao painel</Link>
    <h1>Pagamentos de teste</h1>
    {!list.length && <p>Nenhum pagamento registrado.</p>}
    <ul className="menu-grid">{list.map((item) => { const reminder = reminderLink(item); return <li key={item.id} className="panel">
      <h2>Pedido #{item.number}</h2>
      <p>{item.method === "pix" ? "Pix" : "Cartão"} · {labels[item.financialStatus]} · {formatPrice(item.total ?? 0)}</p>
      {item.providerId && <p>Identificador Mercado Pago: {item.providerId}</p>}
      {item.providerFee !== null && <p>Taxa informada pelo Mercado Pago: {formatPrice(item.providerFee)}</p>}
      {item.providerNet !== null && <p>Valor líquido informado pelo Mercado Pago: {formatPrice(item.providerNet)}</p>}
      {item.commission > 0 && <p>Comissão prevista no sandbox: {formatPrice(item.commission)}</p>}
      {item.financialStatus === "approved" && item.operationalStatus === "awaiting_payment" && <p>Pagamento requer revisão. O pedido não foi liberado à cozinha.</p>}
      {reminder && <a className="button secondary" href={reminder} target="_blank" rel="noreferrer">Abrir lembrete autorizado no WhatsApp</a>}
      {item.providerId && <PaymentActions slug={slug} id={item.id} status={item.financialStatus} />}
    </li>; })}</ul>
  </section>;
}
