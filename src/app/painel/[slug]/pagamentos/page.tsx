import Link from "next/link";
import { notFound } from "next/navigation";
import { CreditCard } from "lucide-react";
import { and, desc, eq } from "drizzle-orm";
import { appOrigin } from "@/lib/app-origin";
import { restaurantAccess } from "@/lib/access";
import { db } from "@/lib/db";
import { listFinancialReview } from "@/lib/financial-guard";
import { formatPrice } from "@/lib/money";
import { orderPayments, orders } from "@/lib/schema";
import { requireUser } from "@/lib/session";
import { MercadoPagoSettings } from "../../../mercado-pago-settings";
import { PaymentActions } from "./forms";

const quantity = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });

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

export default async function Payments({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ mercadoPago?: string }> }) {
  const { slug } = await params;
  const access = await restaurantAccess(await requireUser(), slug);
  if (access?.role !== "owner") notFound();
  const [list, review] = await Promise.all([db().select({
    id: orders.id, number: orders.number, financialStatus: orders.financialStatus, operationalStatus: orders.operationalStatus,
    checkout: orders.checkout, expiresAt: orders.expiresAt, total: orders.totalCents, providerId: orderPayments.providerPaymentId, method: orderPayments.method, commission: orderPayments.commissionCents, providerFee: orderPayments.providerFeeCents, providerNet: orderPayments.providerNetCents,
  }).from(orders).innerJoin(orderPayments, and(eq(orderPayments.orderId, orders.id), eq(orderPayments.tenantId, orders.tenantId)))
    .where(eq(orders.tenantId, access.tenant.id)).orderBy(desc(orders.number)).limit(50), listFinancialReview(access.tenant.id)]);
  const { mercadoPago } = await searchParams;
  return <section className="workspace-payments">
    <header className="workspace-page-heading module-intro"><CreditCard aria-hidden /><h1>Pagamentos de teste</h1>
      <div className="actions"><Link href={`/painel/${slug}`}>Voltar ao painel</Link><Link href={`/painel/${slug}/planos`}>Plano FoodFlow e uso</Link></div></header>
    <MercadoPagoSettings slug={slug} tenantId={access.tenant.id} result={typeof mercadoPago === "string" ? mercadoPago : undefined} />
    <details className="panel">
      <summary>Pagamentos que exigem revisão {review.length > 0 && `(${review.length}${review.length === 50 ? "+" : ""})`}</summary>
      {review.length ? <ul>{review.map((item) => <li key={item.id}>
        <strong>Pedido #{item.number}{item.totalCents === null ? "" : ` · ${formatPrice(item.totalCents)}`}</strong>
        <ul>{item.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
        {item.shortages.length > 0 && <ul>{item.shortages.map((shortage) => <li key={shortage.ingredient}>
          {shortage.ingredient} · Necessário {quantity.format(shortage.required / 1000)} {shortage.unit}
          {" · Saldo "}{quantity.format(shortage.available / 1000)} {shortage.unit}
        </li>)}</ul>}
        {item.providerPaymentId && <p>Identificador Mercado Pago: {item.providerPaymentId}</p>}
      </li>)}</ul> : <p>Nenhum pagamento aprovado com confirmação incompleta ou bloqueado para a cozinha.</p>}
    </details>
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
