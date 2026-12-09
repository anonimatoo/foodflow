import { eq, sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import { listBillingPlans } from "@/lib/billing";
import { db } from "@/lib/db";
import { formatPrice } from "@/lib/money";
import { isPlatformAdmin } from "@/lib/platform-admin";
import { billingAccounts, financialAudit, tenants } from "@/lib/schema";
import { requireUser } from "@/lib/session";
import { EditCommission, EditPlan } from "./forms";

export default async function PlatformBilling() {
  if (!isPlatformAdmin(await requireUser())) notFound();
  const [plans, contracts, revenue] = await Promise.all([
    listBillingPlans(false),
    db().select({ id: tenants.id, name: tenants.tradeName }).from(billingAccounts)
      .innerJoin(tenants, eq(tenants.id, billingAccounts.tenantId)).limit(100),
    db().select({ cents: sql<number>`coalesce(sum(${financialAudit.amountCents}),0)::bigint`.mapWith(Number) }).from(financialAudit)
      .where(eq(financialAudit.action, "billing.provider_amount_changed")),
  ]);
  return <section className="menu"><h1>Administração FoodFlow Pro</h1>
    <p>{contracts.length} vínculos recentes disponíveis. Total informado pelo sandbox nas assinaturas: {formatPrice(revenue[0].cents)}.</p>
    <ul className="menu-grid">{plans.map((plan) => <li key={plan.key} className="panel"><h2>{plan.name}</h2><EditPlan plan={plan} /></li>)}
      <li className="panel"><h2>Novo plano</h2><EditPlan /></li>
      <li className="panel"><h2>Comissão de teste por restaurante</h2><EditCommission tenants={contracts} /></li>
    </ul>
  </section>;
}
