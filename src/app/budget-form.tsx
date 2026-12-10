"use client";

import { useActionState } from "react";
import { saveBudget } from "./budget-action";

export function BudgetForm({ slug, cents, allows, dailyLimit }: { slug: string; cents: number; allows: boolean; dailyLimit: number }) {
  const [state, action, pending] = useActionState(saveBudget.bind(null, slug), {});
  return <form action={action} className="form">
    <label>Limite diário de mensagens<input name="daily" type="number" min={0} max={5000} defaultValue={dailyLimit} required /></label>
    <label>Limite mensal em reais<input name="monthly" inputMode="decimal" defaultValue={(cents / 100).toFixed(2).replace(".", ",")} required /></label>
    <label className="check-label"><input type="checkbox" name="allowPaid" defaultChecked={allows} /> Permitir que uma integração futura reserve parte desse orçamento</label>
    {state.message && <p role="status">{state.message}</p>}
    <button className="button secondary" disabled={pending}>Salvar orçamento</button>
  </form>;
}
