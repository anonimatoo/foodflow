import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/app/print-button";
import { formatPrice } from "@/lib/money";
import { isPlatformAdmin } from "@/lib/platform-admin";
import { platformReport, platformReportLabels } from "@/lib/platform-report";
import { requireUser } from "@/lib/session";

const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "America/Sao_Paulo" });

export default async function PrintablePlatformReport() {
  if (!isPlatformAdmin(await requireUser())) notFound();
  const report = await platformReport();

  return <section className="print-document">
    <div className="actions no-print"><Link href="/admin">Voltar à administração</Link><PrintButton /></div>
    <article className="panel">
      <h1>Relatório financeiro FoodFlow Pro</h1>
      <p>Homologação · {date.format(new Date())} · Documento não fiscal</p>
      <dl className="menu-grid">{Object.entries(platformReportLabels).map(([key, label]) => <div key={key}>
        <dt>{label}</dt><dd>{key.endsWith("Cents") ? formatPrice(report[key as keyof typeof report]) : report[key as keyof typeof report]}</dd>
      </div>)}</dl>
    </article>
  </section>;
}
