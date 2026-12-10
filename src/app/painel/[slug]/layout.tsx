import Link from "next/link";
import { ExternalLink, Zap } from "lucide-react";
import { notFound } from "next/navigation";
import { mayEditMenu } from "@/lib/access";
import { mayUseKitchen } from "@/lib/kitchen";
import { WorkspaceNav } from "./workspace-nav";
import { workspaceAccess } from "./workspace-access";

export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await workspaceAccess(slug);
  if (!access) notFound();
  return <div className="workbench">
    <WorkspaceNav slug={slug} name={access.tenant.tradeName} catalog={mayEditMenu(access.role)}
      kitchen={mayUseKitchen(access.role)} owner={access.role === "owner"} />
    <div className="workspace-frame">
      <header className="workspace-top no-print">
        <Link className="workspace-tenant" href="/painel"><span aria-hidden>{access.tenant.tradeName.slice(0, 2).toUpperCase()}</span><strong>{access.tenant.tradeName}</strong></Link>
        <div className="workspace-top-actions">
          <Link href={`/cardapio/${slug}`} className="button secondary"><ExternalLink size={16} aria-hidden /> Cardápio público</Link>
          {mayEditMenu(access.role) && <details><summary className="button secondary"><Zap size={16} aria-hidden /> Ações rápidas</summary>
            <div className="quick-popover"><Link href={`/painel/${slug}?secao=catalogo#novo-produto`}>Cadastrar produto</Link>
              <Link href={`/painel/${slug}?secao=importar`}>Smart Import</Link><Link href={`/painel/${slug}?secao=tema`}>Theme Studio</Link></div>
          </details>}
        </div>
      </header>
      <div className="workbench-content" id="workspace-content">{children}</div>
    </div>
  </div>;
}
