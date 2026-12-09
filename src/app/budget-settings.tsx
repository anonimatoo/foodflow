import { messageBudgetSummary } from "@/lib/message-budget";
import { formatPrice } from "@/lib/money";
import { BudgetForm } from "./budget-form";

export async function BudgetSettings({ slug, tenantId }: { slug: string; tenantId: string }) {
  const { monthlyMicros, allowPaid, consumedMicros, reservedMicros, dailyLimit, dailyCount } = await messageBudgetSummary(tenantId);
  const monthUsed = reservedMicros + consumedMicros;
  return <section className="panel branding-panel">
    <h2>Orçamento de mensagens</h2>
    <p>O Modo Zero usa atendimento manual. O número de teste da Meta, quando habilitado, usa estes limites.</p>
    <p>Reservado no mês: {formatPrice(reservedMicros / 10000)} · Consumido: {formatPrice(consumedMicros / 10000)}.</p>
    <p>Tentativas registradas hoje: {dailyCount} de {dailyLimit}.</p>
    {dailyLimit > 0 && dailyCount * 5 >= dailyLimit * 4 && <p role="status">{dailyCount >= dailyLimit ? "Limite diário atingido." : "Pelo menos 80% do limite diário foi usado."}</p>}
    {monthlyMicros > 0 && monthUsed * 5 >= monthlyMicros * 4 && <p role="status">{monthUsed >= monthlyMicros ? "Orçamento mensal comprometido." : "Pelo menos 80% do orçamento mensal foi comprometido."}</p>}
    <BudgetForm dailyLimit={dailyLimit} slug={slug} cents={monthlyMicros / 10000} allows={allowPaid} />
  </section>;
}
