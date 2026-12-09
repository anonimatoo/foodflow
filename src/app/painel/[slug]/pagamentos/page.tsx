import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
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

export default async function Payments({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await restaurantAccess(await requireUser(), slug);
  if (access?.role !== "owner") notFound();
  const list = await db().select({
    id: orders.id, number: orders.number, financialStatus: orders.financialStatus, operationalStatus: orders.operationalStatus,
    total: orders.totalCents, providerId: orderPayments.providerPaymentId, method: orderPayments.method,
  }).from(orders).innerJoin(orderPayments, and(eq(orderPayments.orderId, orders.id), eq(orderPayments.tenantId, orders.tenantId)))
    .where(eq(orders.tenantId, access.tenant.id)).orderBy(desc(orders.number)).limit(50);
  return <section className="menu">
    <Link href={`/painel/${slug}`}>Voltar ao painel</Link>
    <h1>Pagamentos de teste</h1>
    {!list.length && <p>Nenhum pagamento registrado.</p>}
    <ul className="menu-grid">{list.map((item) => <li key={item.id} className="panel">
      <h2>Pedido #{item.number}</h2>
      <p>{item.method === "pix" ? "Pix" : "Cartão"} · {labels[item.financialStatus]} · {formatPrice(item.total ?? 0)}</p>
      {item.financialStatus === "approved" && item.operationalStatus === "awaiting_payment" && <p>Pagamento requer revisão. O pedido não foi liberado à cozinha.</p>}
      {item.providerId && <PaymentActions slug={slug} id={item.id} status={item.financialStatus} />}
    </li>)}</ul>
  </section>;
}
