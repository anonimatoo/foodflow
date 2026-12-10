import { and, eq, isNotNull } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/lib/db";
import { listCategories } from "@/lib/catalog";
import { listProducts, restaurantSettings } from "@/lib/menu";
import { getSandboxConnection } from "@/lib/mercado-pago/oauth";
import { printDevices } from "@/lib/schema";

export async function SetupGuide({ slug, tenantId, owner }: { slug: string; tenantId: string; owner: boolean }) {
  const [products, settings, categories, sandbox, printers] = await Promise.all([
    listProducts(tenantId), restaurantSettings(tenantId), listCategories(tenantId),
    owner ? getSandboxConnection(tenantId) : undefined,
    owner ? db().select({ id: printDevices.id }).from(printDevices).where(and(eq(printDevices.tenantId, tenantId),
      eq(printDevices.active, true), isNotNull(printDevices.lastSeenAt))).limit(1) : [],
  ]);
  const base = `/painel/${slug}`;
  const settingsUrl = base + "?secao=configuracoes";
  const steps = [
    { name: "Cadastrar estabelecimento", done: true, href: "/painel" },
    { name: "Escolher um tema", done: Boolean(settings?.menuTheme), href: base + "?secao=tema" },
    { name: "Adicionar logotipo ou banner", done: Boolean(settings?.logoUrl || settings?.bannerUrl), href: settingsUrl },
    { name: "Definir horários e tempo de preparo", done: Boolean(settings?.preparationMinutes && settings.serviceHours), href: settingsUrl },
    { name: "Organizar a primeira categoria", done: categories.length > 0, href: base + "?secao=catalogo#categorias" },
    { name: "Cadastrar ou importar o primeiro produto", done: products.length > 0, href: base + "/catalogo" },
    { name: "Publicar um produto no cardápio", done: products.some((product) => product.isActive), href: base + "/catalogo" },
  ];
  const completed = steps.filter((step) => step.done).length;
  const percent = Math.round(100 * completed / steps.length);
  const next = steps.find((step) => !step.done);

  return <>
    <header className="workspace-page-heading module-intro"><h1>Guia de configuração</h1>
      <p>{completed} de {steps.length} etapas do cardápio concluídas · {percent}%</p>
      <Link className="button secondary" href={next?.href ?? `/cardapio/${slug}`}>{next ? "Continuar configuração" : "Abrir cardápio público"}</Link>
    </header>
    <section className="panel setup-guide">
      <h2>Preparação do cardápio</h2>
      <progress aria-label="Progresso da configuração do cardápio" max={steps.length} value={completed} />
      <ol>{steps.map((step) => <li key={step.name}><span>{step.done ? "Concluída" : "Pendente"}</span>
        <Link href={step.href}>{step.name}</Link></li>)}</ol>
      <div className="actions"><Link href={base + "?secao=importar"}>Importar cardápio</Link>
        <Link href={`/cardapio/${slug}`}>Ver cardápio e QR Code</Link></div>
    </section>
    <section className="panel setup-guide">
      <h2>Integrações opcionais</h2>
      <ul>
        <li><Link href={base + "?secao=whatsapp"}>WhatsApp</Link>
          <p>{settings?.whatsapp ? "Contato público cadastrado." : "Contato público ainda não cadastrado."} A automação oficial tem validação própria.</p></li>
        {owner && <li><Link href={base + "/pagamentos"}>Mercado Pago sandbox</Link>
          <p>{sandbox ? sandbox.expiresAt.getTime() > new Date().getTime() ? "Autorização de teste armazenada." : "Autorização de teste expirada." : "Nenhuma autorização de teste."}</p></li>}
        {owner && <li><Link href={base + "/impressao"}>Impressão térmica</Link>
          <p>{printers.length ? "Um agente ativo já entrou em contato." : "Aguardando o primeiro contato de um agente ativo."}</p></li>}
      </ul>
    </section>
  </>;
}
