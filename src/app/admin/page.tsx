import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { listBillingPlans } from "@/lib/billing";
import { db } from "@/lib/db";
import { formatPrice } from "@/lib/money";
import { platformReport, platformReportLabels } from "@/lib/platform-report";
import { isPlatformAdmin } from "@/lib/platform-admin";
import { billingAccounts, tenants } from "@/lib/schema";
import { requireUser } from "@/lib/session";
import { EditCommission, EditPlan, RecordOperatingCost } from "./forms";

export default async function PlatformBilling() {
  if (!isPlatformAdmin(await requireUser())) notFound();
  const [plans, contracts, report] = await Promise.all([
    listBillingPlans(false),
    db().select({ id: tenants.id, name: tenants.tradeName }).from(billingAccounts)
      .innerJoin(tenants, eq(tenants.id, billingAccounts.tenantId)).limit(100),
    platformReport(),
  ]);
  return <section className="menu"><h1>Administração FoodFlow Pro</h1>
    <section className="panel">
      <div className="heading"><h2>Indicadores de homologação</h2><div className="actions"><a href="/admin/relatorio.csv">Exportar CSV</a><a href="/admin/relatorio">Imprimir ou salvar PDF</a></div></div>
      <dl className="menu-grid">{Object.entries(platformReportLabels).map(([key, label]) => <div key={key}>
        <dt>{label}</dt><dd>{key.endsWith("Cents") ? formatPrice(report[key as keyof typeof report]) : report[key as keyof typeof report]}</dd>
      </div>)}</dl>
    </section>
    <ul className="menu-grid">{plans.map((plan) => <li key={plan.key} className="panel"><h2>{plan.name}</h2><EditPlan plan={plan} /></li>)}
      <li className="panel"><h2>Custo operacional</h2><RecordOperatingCost /></li>
      <li className="panel"><h2>Novo plano</h2><EditPlan /></li>
      <li className="panel"><h2>Comissão de teste por restaurante</h2><EditCommission tenants={contracts} /></li>
    </ul>
  </section>;
}
