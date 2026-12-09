"use client";

import { useState, type FormEvent } from "react";
import { formatPrice } from "@/lib/money";
import { simulateContribution } from "@/lib/profit";
import { priceInCents } from "@/lib/validation";

const amounts = [
  ["priceCents", "Preço de venda"], ["discountCents", "Desconto em reais"],
  ["recipeCents", "Custo total da receita"], ["packagingCents", "Embalagem por unidade"],
  ["fixedFeeCents", "Taxas fixas por unidade"],
] as const;
const rates = [
  ["paymentBps", "Taxa de pagamento (%)"], ["taxBps", "Imposto (%)"], ["commissionBps", "Comissão (%)"],
] as const;

function inputAmount(cents?: number) {
  return cents === undefined ? "" : (cents / 100).toFixed(2).replace(".", ",");
}

export function ProfitSimulator({ priceCents, recipeCents, portions }: { priceCents?: number; recipeCents?: number; portions?: number }) {
  const initial = { priceCents: inputAmount(priceCents), recipeCents: inputAmount(recipeCents) };
  const [result, setResult] = useState<ReturnType<typeof simulateContribution>>();
  const [invalid, setInvalid] = useState(false);

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const decimal = (name: string) => priceInCents(String(form.get(name) ?? "").trim());
    const outcome = simulateContribution({
      priceCents: decimal("priceCents"), discountCents: decimal("discountCents"), recipeCents: decimal("recipeCents"),
      packagingCents: decimal("packagingCents"), fixedFeeCents: decimal("fixedFeeCents"),
      portions: Number(form.get("portions")), paymentBps: decimal("paymentBps"),
      taxBps: decimal("taxBps"), commissionBps: decimal("commissionBps"),
    });
    setResult(outcome);
    setInvalid(!outcome);
  }

  return <form className="form" onSubmit={calculate} onInput={() => { setResult(undefined); setInvalid(false); }}>
    <p>Informe os valores em reais. Digite zero somente para custos que realmente não se aplicam.</p>
    <div className="menu-grid">
      {amounts.map(([key, label]) => <label key={key}>{label}<input name={key} defaultValue={key in initial ? initial[key as keyof typeof initial] : undefined} required inputMode="decimal" maxLength={8} /></label>)}
      <label>Porções por receita<input name="portions" type="number" min={1} max={100000} step={1} defaultValue={portions} required /></label>
      {rates.map(([key, label]) => <label key={key}>{label}<input name={key} required inputMode="decimal" maxLength={5} /></label>)}
    </div>
    <button className="button">Calcular margem</button>
    {invalid && <p className="error" role="alert">Revise os valores. O desconto deve caber no preço e as porcentagens somadas devem ficar abaixo de 100%.</p>}
    {result && <section aria-label="Resultado da simulação" role="status">
      {result.contributionCents < 0 && <strong className="error">Margem de contribuição negativa.</strong>}
      <dl className="menu-grid">
        <div><dt>Venda após desconto</dt><dd>{formatPrice(result.netSaleCents)}</dd></div>
        <div><dt>Ingrediente por porção</dt><dd>{formatPrice(result.ingredientCents)}</dd></div>
        <div><dt>Custo direto por porção</dt><dd>{formatPrice(result.unitCostCents)}</dd></div>
        <div><dt>Custo percentual após desconto</dt><dd>{formatPrice(result.percentageCostCents)}</dd></div>
        <div><dt>Contribuição por porção</dt><dd>{formatPrice(result.contributionCents)}</dd></div>
        {result.marginPercent !== null && <div><dt>Margem de contribuição</dt><dd>{result.marginPercent.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</dd></div>}
        <div><dt>Preço mínimo estimado</dt><dd>{formatPrice(result.breakEvenCents)}</dd></div>
      </dl>
    </section>}
  </form>;
}
