import { notFound } from "next/navigation";
import { z } from "zod";
import { canTrackConsumerOrder } from "@/lib/consumer-data";
import { formatPrice } from "@/lib/money";
import { loadPaymentOrder, sandboxCardConfigured, sellerConnection } from "@/lib/mercado-pago/payments";
import { retryPix } from "../../checkout/actions";
import { TestCard } from "./test-card";
import { PixDetails } from "./pix-details";
import { RefreshOrder } from "./refresh";

export const metadata = { robots: { index: false, follow: false } };

const status = {
  awaiting_payment: "Aguardando pagamento", processing: "Em processamento", approved: "Pagamento aprovado",
  refused: "Pagamento recusado", expired: "Pix expirado", cancelled: "Cancelado",
  partially_refunded: "Reembolso parcial", refunded: "Reembolsado", disputed: "Em contestação",
};

const operation: Partial<Record<string, string>> = {
  confirmed: "Pedido confirmado", preparing: "Em preparação", ready: "Pronto",
  out_for_delivery: "Saiu para entrega", completed: "Concluído",
};

export default async function TrackOrder({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ consulta?: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const record = await loadPaymentOrder(id);
  if (!record || !await canTrackConsumerOrder(record.order.tenantId, id, record.order.consumerPrivate)) notFound();
  const { order, charge } = record;
  const pending = ["awaiting_payment", "processing"].includes(order.financialStatus);
  const expired = pending && new Date() >= order.expiresAt;
  const seller = charge.method === "card" && pending && !expired && !charge.providerPaymentId && sandboxCardConfigured()
    ? await sellerConnection(order.tenantId) : undefined;
  return <section className="panel auth">
    <RefreshOrder enabled={pending && !expired || order.financialStatus === "approved" && order.operationalStatus !== "completed"} />
    <p>{order.checkout?.shopName}</p><h1>Pedido #{order.number}</h1>
    <p>Homologação · {charge.method === "pix" ? "Pix" : "Cartão"} de teste · {formatPrice(order.totalCents ?? order.subtotalCents)}</p>
    <h2>{expired ? "Prazo do pagamento encerrado" : status[order.financialStatus]}</h2>
    {operation[order.operationalStatus] && <p>{operation[order.operationalStatus]}</p>}
    {order.financialStatus === "approved" && order.operationalStatus === "awaiting_payment" && <p>Pagamento recebido fora do fluxo normal. O restaurante precisa revisar o pedido.</p>}
    {seller?.providerSellerId === charge.sellerId && seller.publicKey && order.totalCents && <TestCard orderId={order.id} keyValue={seller.publicKey} total={order.totalCents} maxInstallments={order.checkout?.maxInstallments ?? 12} />}
    {pending && !expired && charge.pixCode && <PixDetails code={charge.pixCode} expiresAt={order.expiresAt.toISOString()} />}
    {(await searchParams).consulta && <p role="status">Consulta temporariamente indisponível.</p>}
    {(charge.providerPaymentId || (!expired && charge.method === "pix")) && pending && <form className="form" action={retryPix.bind(null, id)}>
      <button className="button secondary">{charge.providerPaymentId ? "Consultar situação" : "Tentar gerar Pix de teste"}</button>
    </form>}
  </section>;
}
