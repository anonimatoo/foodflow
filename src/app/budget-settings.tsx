import { messageBudgetSummary } from "@/lib/message-budget";
import { formatPrice } from "@/lib/money";
import { BudgetForm } from "./budget-form";

export async function BudgetSettings({ slug, tenantId }: { slug: string; tenantId: string }) {
  const { monthlyMicros, allowPaid, consumedMicros, reservedMicros, dailyLimit, dailyCount } = await messageBudgetSummary(tenantId);
  return <section className="panel branding-panel">
    <h2>Orçamento de mensagens</h2>
    <p>O Modo Zero usa atendimento manual. O número de teste da Meta, quando habilitado, usa estes limites.</p>
    <p>Reservado no mês: {formatPrice(reservedMicros / 10000)} · Consumido: {formatPrice(consumedMicros / 10000)}.</p>
    <p>Tentativas registradas hoje: {dailyCount} de {dailyLimit}.</p>
    <BudgetForm dailyLimit={dailyLimit} slug={slug} cents={monthlyMicros / 10000} allows={allowPaid} />
  </section>;
}
