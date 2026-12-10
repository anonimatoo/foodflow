"use client";

import { formatPrice } from "@/lib/money";
import { useActionState } from "react";
import { financeSettings } from "./actions";

type Settings = { businessAddress: string | null; cancellationPolicy: string | null; maxInstallments: number };
type Coupon = { id: string; code: string; active: boolean };

export function ProfileForm({ slug, settings }: { slug: string; settings?: Settings }) {
  const [state, submit, pending] = useActionState(financeSettings.bind(null, slug), {});
  return <form className="form" action={submit}>
    <input type="hidden" name="operation" value="profile" />
    <label>Endereço comercial<input name="address" maxLength={250} defaultValue={settings?.businessAddress ?? ""} /></label>
    <label>Política de cancelamento<textarea name="cancellation" maxLength={500} defaultValue={settings?.cancellationPolicy ?? ""} /></label>
    <label>Máximo de parcelas<input name="installments" type="number" min={1} max={12} required defaultValue={settings?.maxInstallments ?? 12} /></label>
    <FormMessage state={state} />
    <button className="button" disabled={pending}>Salvar dados do checkout</button>
  </form>;
}

export function CouponForm({ slug }: { slug: string }) {
  const [state, submit, pending] = useActionState(financeSettings.bind(null, slug), {});
  return <form className="form" action={submit}>
    <input type="hidden" name="operation" value="coupon" />
    <label>Código do cupom<input name="code" required minLength={3} maxLength={28} /></label>
    <label>Tipo de desconto<select name="kind"><option value="fixed">Valor em reais</option><option value="percent">Percentual</option></select></label>
    <label>Valor do desconto<input name="amount" inputMode="decimal" required /></label>
    <label>Subtotal mínimo em reais<input name="minimum" inputMode="decimal" required defaultValue="0" /></label>
    <label>Limite de usos<input name="maxUses" type="number" min={1} max={100000} placeholder="Sem limite" /></label>
    <FormMessage state={state} />
    <button className="button secondary" disabled={pending}>Criar cupom</button>
  </form>;
}

export function DisableCoupon({ slug, coupon }: { slug: string; coupon: Coupon }) {
  const [state, submit, pending] = useActionState(financeSettings.bind(null, slug), {});
  return <form action={submit} className="actions">
    <input type="hidden" name="operation" value="disable" /><input type="hidden" name="id" value={coupon.id} />
    {coupon.active && <button className="button secondary" disabled={pending} aria-label={`Desativar cupom ${coupon.code}`}>Desativar</button>}
    <FormMessage state={state} />
  </form>;
}

export function TrialForm({ slug, plans }: { slug: string; plans: { key: string; name: string; trialDays: number }[] }) {
  const [state, submit, pending] = useActionState(financeSettings.bind(null, slug), {});
  return <form className="form" action={submit}>
    <input type="hidden" name="operation" value="trial" />
    <label>Plano para experimentar<select name="plan">{plans.map((plan) =>
      <option key={plan.key} value={plan.key}>{plan.name} · {plan.trialDays} dias</option>)}</select></label>
    <label className="check-label"><input name="consent" type="checkbox" required /> Confirmo o período experimental sem cobrança nem renovação automática.</label>
    <FormMessage state={state} />
    <button className="button secondary" disabled={pending}>Começar período experimental</button>
  </form>;
}

function FormMessage({ state }: { state: { error?: string; message?: string } }) {
  return state.error ? <p role="alert" className="error">{state.error}</p> : state.message ? <p role="status">{state.message}</p> : null;
}

export function SubscriptionForm({ slug, plans, contract }: {
  slug: string; plans: { key: string; name: string; monthlyCents: number; annualCents: number | null; orderFeeCents: number }[];
  contract?: { state: string; providerReference: string | null; providerCheckoutUrl: string | null };
}) {
  const [state, submit, pending] = useActionState(financeSettings.bind(null, slug), {});
  const mayCreate = !contract || ["trial", "cancelled"].includes(contract.state);
  return <form action={submit} className="form">
    {mayCreate && <>
      <label>Plano de assinatura<select name="plan">{plans.flatMap((plan) => {
        const monthly = <option key={`${plan.key}:1`} value={`${plan.key}:${plan.monthlyCents}:${plan.orderFeeCents}:1`}>{plan.name} · {formatPrice(plan.monthlyCents)}/mês · {formatPrice(plan.orderFeeCents)}/pedido pago</option>;
        if (plan.annualCents === null) return [monthly];
        return [monthly, <option key={`${plan.key}:12`} value={`${plan.key}:${plan.annualCents}:${plan.orderFeeCents}:12`}>{plan.name} · {formatPrice(plan.annualCents)}/ano · {formatPrice(plan.orderFeeCents)}/pedido pago</option>];
      })}</select></label>
      <label>E-mail do comprador de teste<input name="payer" type="email" required /></label>
      <label className="check-label"><input name="consent" type="checkbox" required /> Autorizo iniciar a assinatura exclusivamente no sandbox.</label>
      <button name="operation" value="subscribe" disabled={pending} className="button">Preparar autorização de teste</button>
    </>}
    {!mayCreate && contract.providerCheckoutUrl && <a className="button" href={contract.providerCheckoutUrl} rel="noreferrer">Autorizar no Mercado Pago</a>}
    {!mayCreate && contract.providerReference && <div className="actions">
      <button name="operation" value="sync" className="button secondary" disabled={pending}>Consultar assinatura</button>
      <button name="operation" value="cancel" className="button secondary" disabled={pending}>Cancelar assinatura de teste</button>
    </div>}
    <FormMessage state={state} />
  </form>;
}

export function SaveRecommendation({ slug }: { slug: string }) {
  const [state, submit, pending] = useActionState(financeSettings.bind(null, slug), {});
  return <form action={submit} className="form">
    <button name="operation" value="pricing" className="button secondary" disabled={pending}>Registrar estimativa atual</button>
    <FormMessage state={state} />
  </form>;
}
