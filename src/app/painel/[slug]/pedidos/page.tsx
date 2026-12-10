import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { ClipboardList } from "lucide-react";
import { mayEditMenu } from "@/lib/access";
import { db } from "@/lib/db";
import { formatPrice } from "@/lib/money";
import { orders } from "@/lib/schema";
import { workspaceAccess } from "../workspace-access";

const paymentLabels: Record<string, string> = {
  awaiting_payment: "Aguardando pagamento", processing: "Em processamento", approved: "Aprovado", refused: "Recusado",
  expired: "Expirado", cancelled: "Cancelado", partially_refunded: "Estorno parcial", refunded: "Estornado", disputed: "Em contestação",
};
const operationLabels: Record<string, string> = {
  awaiting_payment: "Aguardando liberação", confirmed: "Confirmado", preparing: "Em preparação",
  ready: "Pronto", out_for_delivery: "Saiu para entrega", completed: "Concluído", cancelled: "Cancelado",
};

export default async function OrdersPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await workspaceAccess(slug);
  if (!access || !mayEditMenu(access.role)) notFound();
  const recent = await db().select({
    id: orders.id, number: orders.number, total: orders.totalCents, created: orders.createdAt,
    payment: orders.financialStatus, operation: orders.operationalStatus,
  }).from(orders).where(eq(orders.tenantId, access.tenant.id)).orderBy(desc(orders.createdAt), desc(orders.id)).limit(50);
  const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
  return <>
    <header className="workspace-page-heading module-intro"><ClipboardList aria-hidden /><h1>Pedidos</h1><p>Até 50 pedidos mais recentes do restaurante.</p></header>
    {recent.length ? <ul className="premium-order-list">{recent.map((item) => <li key={item.id} className="panel">
      <h2>Pedido #{item.number}</h2><time dateTime={item.created.toISOString()}>{date.format(item.created)}</time>
      <dl><div><dt>Pagamento</dt><dd>{paymentLabels[item.payment] ?? item.payment}</dd></div>
        <div><dt>Operação</dt><dd>{operationLabels[item.operation] ?? item.operation}</dd></div>
        {item.total !== null && <div><dt>Total</dt><dd>{formatPrice(item.total)}</dd></div>}</dl>
    </li>)}</ul> : <section className="panel empty"><ClipboardList aria-hidden /><h2>Nenhum pedido registrado</h2><p>Os pedidos recebidos pelo checkout aparecerão aqui.</p>
      <Link href={`/cardapio/${slug}`}>Abrir cardápio público</Link></section>}
  </>;
}
