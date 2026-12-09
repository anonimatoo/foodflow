"use client";

import { useActionState } from "react";
import { savePlatformBilling } from "./actions";

const amount = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

export function EditPlan({ plan }: { plan?: { key: string; name: string; monthlyCents: number; annualCents: number | null; orderFeeCents: number; trialDays: number; active: boolean } }) {
  const [state, action, pending] = useActionState(savePlatformBilling, {});
  return <form action={action} className="form">
    <label>Código do plano<input name="key" defaultValue={plan?.key} readOnly={Boolean(plan)} required maxLength={32} /></label>
    <label>Nome<input name="name" defaultValue={plan?.name} required maxLength={70} /></label>
    <label>Mensalidade em reais<input name="monthly" defaultValue={amount(plan?.monthlyCents ?? 0)} required inputMode="decimal" /></label>
    <label>Preço anual em reais<input name="annual" defaultValue={plan?.annualCents == null ? "" : amount(plan.annualCents)} inputMode="decimal" placeholder="Opcional" /></label>
    <label>Taxa por pedido pago em reais<input name="orderFee" defaultValue={amount(plan?.orderFeeCents ?? 0)} required inputMode="decimal" /></label>
    <label>Dias de avaliação<input name="trialDays" type="number" min={0} max={365} defaultValue={plan?.trialDays ?? 0} required /></label>
    <label className="check-label"><input name="active" type="checkbox" defaultChecked={plan?.active ?? true} /> Disponível no catálogo</label>
    {state.message && <p role="status">{state.message}</p>}{state.error && <p role="alert" className="error">{state.error}</p>}
    <button className="button secondary" disabled={pending}>Salvar plano</button>
  </form>;
}

export function EditCommission({ tenants }: { tenants: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(savePlatformBilling, {});
  return <form className="form" action={action}>
    <input type="hidden" name="operation" value="commission" />
    <label>Restaurante com plano<select name="tenantId" required>{tenants.map((tenant) => <option key={tenant.id} value={tenant.id}>{tenant.name}</option>)}</select></label>
    <label>Comissão<select name="kind"><option value="plan">Usar taxa do contrato</option><option value="fixed">Valor fixo por pedido</option><option value="percent">Percentual</option></select></label>
    <label>Valor em reais ou percentual<input name="value" inputMode="decimal" defaultValue="0" /></label>
    <label className="check-label"><input type="checkbox" name="consent" required /> Confirmo que a regra vale para novos pedidos de teste.</label>
    {state.message && <p role="status">{state.message}</p>}{state.error && <p role="alert" className="error">{state.error}</p>}
    <button className="button secondary" disabled={pending || !tenants.length}>Salvar regra de teste</button>
  </form>;
}

export function RecordOperatingCost() {
  const [state, action, pending] = useActionState(savePlatformBilling, {});
  return <form action={action} className="form">
    <input type="hidden" name="operation" value="cost" />
    <label>Descrição<input name="description" maxLength={120} required /></label>
    <label>Valor em reais<input name="cost" inputMode="decimal" required /></label>
    {state.message && <p role="status">{state.message}</p>}{state.error && <p role="alert" className="error">{state.error}</p>}
    <button className="button secondary" disabled={pending}>Registrar custo</button>
  </form>;
}
