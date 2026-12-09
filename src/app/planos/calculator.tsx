"use client";

import { useState } from "react";
import { formatPrice } from "@/lib/money";
import { cheapestPlan, estimateAnnual, estimatePlan } from "@/lib/pricing-calculations";

type Plan = { key: string; name: string; monthlyCents: number; annualCents: number | null; orderFeeCents: number };

export function PricingCalculator({ plans }: { plans: Plan[] }) {
  const [raw, setRaw] = useState("50");
  const count = /^\d{1,5}$/.test(raw) ? Number(raw) : null;
  const best = count === null ? undefined : cheapestPlan(plans, count);
  return <section className="panel">
    <h2>Calculadora de custos</h2>
    <label>Pedidos pagos por mês<input type="number" min={0} max={99999} inputMode="numeric" value={raw}
      onChange={(event) => setRaw(event.target.value)} /></label>
    {count !== null && best ? <>
      <p>Plano mensal estimado mais econômico: <strong>{best.name}</strong>.</p>
      <ul className="product-list">{plans.map((plan) => <li key={plan.key}>
        <span>{plan.name}</span>
        <span>{formatPrice(estimatePlan(plan.monthlyCents, plan.orderFeeCents, count))}/mês
          {plan.annualCents !== null && ` · ${formatPrice(estimateAnnual(plan.annualCents, plan.monthlyCents, plan.orderFeeCents, count))}/ano`}
        </span>
      </li>)}</ul>
    </> : <p>Informe um volume válido para comparar.</p>}
  </section>;
}
