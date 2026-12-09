import Link from "next/link";
import { notFound } from "next/navigation";
import { restaurantAccess } from "@/lib/access";
import { requireUser } from "@/lib/session";
import { ProfitSimulator } from "./simulator";

export default async function ProfitPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await restaurantAccess(await requireUser(), slug);
  if (access?.role !== "owner" && access?.role !== "manager") notFound();

  return <section className="menu">
    <Link href={`/painel/${slug}`}>Voltar ao painel</Link>
    <h1>Simulador de rentabilidade</h1>
    <section className="panel">
      <p>Simule um produto em um canal de venda. A margem de contribuição cobre os custos informados por porção. Despesas gerais e lucro líquido ficam fora desse cálculo.</p>
      <ProfitSimulator />
    </section>
  </section>;
}
