import Link from "next/link";
import { listBillingPlans } from "@/lib/billing";
import { formatPrice } from "@/lib/money";
import { PricingCalculator } from "./calculator";

export const dynamic = "force-dynamic";

export default async function Plans() {
  const plans = await listBillingPlans();
  return <section className="menu">
    <h1>Planos FoodFlow Pro</h1>
    <p>Compare a mensalidade e a taxa por pedido pago para o volume do seu restaurante.</p>
    <ul className="menu-grid">{plans.map((plan) => <li className="panel" key={plan.key}>
      <h2>{plan.name}</h2>
      <p><strong>{formatPrice(plan.monthlyCents)}</strong> por mês</p>
      <p>{plan.orderFeeCents ? `${formatPrice(plan.orderFeeCents)} por pedido pago` : "Sem taxa por pedido"}</p>
      {plan.annualCents !== null && <p>{formatPrice(plan.annualCents)} por ano no plano anual.</p>}
      {plan.trialDays > 0 && <p>{plan.trialDays} dias de teste disponíveis.</p>}
    </li>)}</ul>
    <PricingCalculator plans={plans} />
    <p>O FoodFlow Pro está em homologação. Os valores são condições planejadas para a oferta.</p>
    <Link href="/painel">Acessar painel</Link>
  </section>;
}
