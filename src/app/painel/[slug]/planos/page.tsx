import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { restaurantAccess } from "@/lib/access";
import { estimatePlan, readTenantBilling } from "@/lib/billing";
import { db } from "@/lib/db";
import { restaurantSettings } from "@/lib/menu";
import { sandboxSubscriptions } from "@/lib/mercado-pago/subscriptions";
import { formatPrice } from "@/lib/money";
import { checkoutCoupons, financialAudit } from "@/lib/schema";
import { requireUser } from "@/lib/session";
import { CouponForm, DisableCoupon, ProfileForm, SubscriptionForm, TrialForm } from "./forms";

export default async function RestaurantBilling({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await restaurantAccess(await requireUser(), slug);
  if (access?.role !== "owner") notFound();
  const tenantId = access.tenant.id;
  const [settings, use, coupons, history] = await Promise.all([
    restaurantSettings(tenantId), readTenantBilling(tenantId),
    db().select().from(checkoutCoupons).where(eq(checkoutCoupons.tenantId, tenantId)).orderBy(checkoutCoupons.code),
    db().select().from(financialAudit).where(and(eq(financialAudit.tenantId, tenantId))),
  ]);
  const trials = use.plans.filter((item) => item.trialDays > 0);
  const plan = use.contract?.plan;
  const cost = use.recommendation && estimatePlan(use.recommendation.monthlyCents, use.recommendation.orderFeeCents, use.projected);
  const currentCost = use.contract && plan && estimatePlan(use.contract.account.monthlySnapshotCents ?? plan.monthlyCents,
    use.contract.account.orderFeeSnapshotCents ?? plan.orderFeeCents, use.projected);
  return <section className="menu">
    <Link href={`/painel/${slug}`}>Voltar ao painel</Link>
    <h1>Planos e configuração financeira</h1>
    <div className="panel-grid">
      <section className="panel"><h2>FoodFlow Smart Pricing</h2>
        <p>Plano atual: {plan?.name ?? "sem vínculo"}. {use.orderCount} pedidos pagos no mês. Projeção: {use.projected} pedidos.</p>
        <p>Comissões previstas em pedidos pagos: {formatPrice(use.commissionCents)}.</p>
        {use.recommendation && cost !== undefined && <p>Plano estimado mais econômico: <strong>{use.recommendation.name}</strong> por {formatPrice(cost)} no volume projetado.
          {currentCost !== undefined && currentCost > cost && ` Economia projetada: ${formatPrice(currentCost - cost)}.`}</p>}
        <p>A estimativa usa as tarifas padrão e não altera o plano do restaurante.</p>
        <Link href="/planos">Comparar planos</Link>
        {use.contract && <p>Estado da assinatura: {{ trial: "Experimental", pending: "Aguardando autorização ou confirmação",
          active: "Ativa no sandbox", past_due: "Pagamento pendente ou assinatura pausada", cancelled: "Cancelada" }[use.contract.account.state]}.
          Total confirmado no sandbox: {formatPrice(use.contract.account.chargedCents)}.</p>}
        {sandboxSubscriptions() && <SubscriptionForm slug={slug} plans={use.plans} contract={use.contract?.account} />}
        {!use.contract && trials.length > 0 && <TrialForm slug={slug} plans={trials} />}
      </section>
      <section className="panel"><h2>Identificação e cartão no checkout</h2><ProfileForm slug={slug} settings={settings} /></section>
      <section className="panel"><h2>Cupons do cardápio</h2><CouponForm slug={slug} />
        <ul className="product-list">{coupons.map((coupon) => <li key={coupon.id}>
          <span>{coupon.code} · {coupon.kind === "fixed" ? formatPrice(coupon.amount) : `${coupon.amount / 100}%`} · {coupon.active ? "Ativo" : "Desativado"}</span>
          <DisableCoupon slug={slug} coupon={coupon} />
        </li>)}</ul>
      </section>
      <section className="panel"><h2>Auditoria financeira</h2>
        {history.length === 0 ? <p>Nenhum evento registrado.</p> : <p>{history.length} eventos auditados. Consulte os pedidos no histórico de pagamentos.</p>}
        <Link href={`/painel/${slug}/pagamentos`}>Histórico de pagamentos</Link>
      </section>
    </div>
  </section>;
}
