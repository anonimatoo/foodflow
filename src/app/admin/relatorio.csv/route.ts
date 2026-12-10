import { stringify } from "csv-stringify/sync";
import { notFound } from "next/navigation";
import { isPlatformAdmin } from "@/lib/platform-admin";
import { platformReport, platformReportLabels } from "@/lib/platform-report";
import { requireUser } from "@/lib/session";

export async function GET() {
  if (!isPlatformAdmin(await requireUser())) notFound();
  const data = await platformReport();
  const rows = Object.entries(platformReportLabels).map(([key, label]) => {
    const value = data[key as keyof typeof data];
    return [label, key.endsWith("Cents") ? (value / 100).toFixed(2) : value, key.endsWith("Cents") ? "BRL" : "unidade"];
  });
  return new Response(stringify([["Indicador", "Valor", "Unidade"], ...rows], { bom: true, escape_formulas: true }), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="foodflow-financeiro.csv"',
      "Cache-Control": "private, no-store",
    },
  });
}
