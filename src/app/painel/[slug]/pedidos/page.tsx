import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { ClipboardList } from "lucide-react";
import { mayEditMenu } from "@/lib/access";
import { db } from "@/lib/db";
import { formatPrice } from "@/lib/money";
import { orderItems, orders } from "@/lib/schema";
import { workspaceAccess } from "../workspace-access";

const paymentLabels = {
  awaiting_payment: "Aguardando pagamento", processing: "Em processamento", approved: "Aprovado", refused: "Recusado",
  expired: "Expirado", cancelled: "Cancelado", partially_refunded: "Estorno parcial", refunded: "Estornado", disputed: "Em contestação",
};
const columns = [
  { name: "Novos", states: ["draft", "received", "awaiting_payment"], color: "blue" },
  { name: "Confirmados", states: ["confirmed"], color: "violet" },
  { name: "Em preparação", states: ["preparing"], color: "orange" },
  { name: "Prontos", states: ["ready", "awaiting_pickup"], color: "green" },
  { name: "Em entrega", states: ["out_for_delivery"], color: "purple" },
  { name: "Finalizados", states: ["delivered", "completed"], color: "green" },
  { name: "Cancelados", states: ["cancelled"], color: "red" },
] as const;
const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

export default async function OrdersPage({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ numero?: string; etapa?: string }>;
}) {
  const { slug } = await params;
  const access = await workspaceAccess(slug);
  if (!access || !mayEditMenu(access.role)) notFound();
  const filters = await searchParams;
  const number = typeof filters.numero === "string" && /^[1-9][0-9]{0,8}$/.test(filters.numero) ? Number(filters.numero) : undefined;
  const stage = columns.find((column) => column.color + "-" + column.states[0] === filters.etapa);
  const tenant = access.tenant.id;
  const recent = await db().select({
    id: orders.id, number: orders.number, total: orders.totalCents, created: orders.createdAt,
    payment: orders.financialStatus, operation: orders.operationalStatus,
    modality: sql<string | null>`${orders.checkout}->>'modality'`,
  }).from(orders).where(and(eq(orders.tenantId, tenant), number ? eq(orders.number, number) : undefined,
    stage ? inArray(orders.operationalStatus, [...stage.states]) : undefined))
    .orderBy(desc(orders.createdAt), desc(orders.id)).limit(50);
  const items = recent.length ? await db().select({
    id: orderItems.id, order: orderItems.orderId, name: orderItems.productName, quantity: orderItems.quantity, notes: orderItems.notes,
  }).from(orderItems).where(and(eq(orderItems.tenantId, tenant), inArray(orderItems.orderId, recent.map((item) => item.id)))) : [];
  const byOrder = Map.groupBy(items, (item) => item.order);
  return <>
    <header className="workspace-page-heading module-intro"><ClipboardList aria-hidden /><h1>Pedidos</h1>
      <p>Até 50 pedidos mais recentes por consulta.</p>
      <Link className="button secondary" href={`/painel/${slug}/cozinha`}>Abrir cozinha</Link></header>
    <form className="panel order-filters">
      <label>Número do pedido<input name="numero" inputMode="numeric" pattern="[1-9][0-9]{0,8}" defaultValue={number} /></label>
      <label>Etapa<select aria-label="Etapa" name="etapa" defaultValue={stage ? stage.color + "-" + stage.states[0] : ""}><option value="">Todas</option>
        {columns.map((column) => <option key={column.name} value={column.color + "-" + column.states[0]}>{column.name}</option>)}</select></label>
      <button className="button">Filtrar pedidos</button>
    </form>
    {!recent.length && <section className="panel empty"><ClipboardList aria-hidden /><h2>{number || stage ? "Nenhum pedido encontrado" : "Nenhum pedido registrado"}</h2>
      <Link href={`/cardapio/${slug}`}>Abrir cardápio público</Link></section>}
    <div className="order-board" role="region" aria-label="Quadro de pedidos" tabIndex={0}>
      {(stage ? [stage] : columns).map((column) => {
        const visible = recent.filter((item) => column.states.some((status) => status === item.operation));
        return <section key={column.name} className="order-column" data-color={column.color}>
          <h2>{column.name} <span>{visible.length}</span></h2>
          {visible.length ? <ul>{visible.map((item) => <li key={item.id} className="panel">
            <h3>Pedido #{item.number}</h3><time dateTime={item.created.toISOString()}>{date.format(item.created)}</time>
            <p>{paymentLabels[item.payment]}{item.modality ? item.modality === "delivery" ? " · Entrega" : " · Retirada" : ""}</p>
            {item.total !== null && <strong>{formatPrice(item.total)}</strong>}
            {byOrder.has(item.id) && <details><summary>Itens do pedido</summary><ul>{byOrder.get(item.id)?.map((line) =>
              <li key={line.id}>{line.quantity} × {line.name}{line.notes && <p>{line.notes}</p>}</li>)}</ul></details>}
          </li>)}</ul> : <p>Sem pedidos nesta etapa.</p>}
        </section>;
      })}
    </div>
  </>;
}
