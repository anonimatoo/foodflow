"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowUpRight, BookOpen, Boxes, Calculator, ChefHat, CircleHelp, CreditCard, Image, LayoutDashboard, Menu, Moon, Package, PanelLeftClose, PanelLeftOpen, Printer, Settings, Sun, Users, Utensils } from "lucide-react";

export function WorkspaceNav({ slug, name, catalog, kitchen, owner }: {
  slug: string; name: string; catalog: boolean; kitchen: boolean; owner: boolean;
}) {
  const pathname = usePathname();
  const section = useSearchParams().get("secao");
  const base = `/painel/${slug}`;
  const [collapsed, setCollapsed] = useState(false);
  const [more, setMore] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("foodflow-panel-theme");
    if (saved === "dark") document.body.dataset.panelTheme = saved;
    return () => { delete document.body.dataset.panelTheme; };
  }, []);

  function toggleTheme() {
    const next = document.body.dataset.panelTheme === "dark" ? "light" : "dark";
    document.body.dataset.panelTheme = next;
    localStorage.setItem("foodflow-panel-theme", next);
  }

  const entries = [
    { label: "Visão geral", href: base, icon: LayoutDashboard, enabled: true, mobile: true },
    { label: "Produtos e categorias", href: base + "?secao=catalogo", icon: Package, enabled: catalog, mobile: true },
    { label: "Painel da cozinha", href: base + "/cozinha", icon: ChefHat, enabled: kitchen, mobile: true },
    { label: "Estoque e fichas", href: base + "/estoque", icon: Boxes, enabled: catalog },
    { label: "Rentabilidade", href: base + "/rentabilidade", icon: Calculator, enabled: catalog },
    { label: "Prévia do catálogo", href: base + "/previa", icon: BookOpen, enabled: catalog },
    { label: "Galeria de imagens", href: base + "/imagens", icon: Image, enabled: catalog },
    { label: "Configurações", href: base + "?secao=configuracoes", icon: Settings, enabled: catalog },
    { label: "Guia de configuração", href: base + "?secao=guia", icon: CircleHelp, enabled: catalog },
    { label: "Pagamentos de teste", href: base + "/pagamentos", icon: CreditCard, enabled: owner },
    { label: "Impressão", href: base + "/impressao", icon: Printer, enabled: owner },
    { label: "Equipe", href: base + "/equipe", icon: Users, enabled: owner },
    { label: "Planos e configurações", href: base + "/planos", icon: Settings, enabled: owner },
  ].filter((entry) => entry.enabled);

  function navLink(entry: (typeof entries)[number]) {
    const active = entry.href === (pathname + (pathname === base && section ? "?secao=" + section : ""));
    return <Link prefetch={false} key={entry.label} className={entry.mobile ? "workspace-nav-mobile-item" : undefined}
      href={entry.href} title={entry.label} aria-current={active ? "page" : undefined} onClick={() => setMore(false)}>
      <entry.icon size={19} aria-hidden /><span>{entry.label}</span>
    </Link>;
  }

  return <aside className="workspace-nav no-print" data-collapsed={collapsed}>
    <Link className="workspace-brand" href="/painel" title="Meus restaurantes">
      <span className="workspace-mark"><Utensils size={20} aria-hidden /></span>
      <span><strong>FoodFlow Pro X</strong><small>{name}</small></span>
    </Link>
    <button className="workspace-collapse" type="button" onClick={() => setCollapsed(!collapsed)}
      aria-label={collapsed ? "Expandir menu" : "Recolher menu"} aria-expanded={!collapsed}>
      {collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
    </button>
    <nav className="workspace-links" aria-label="Módulos">{entries.map(navLink)}</nav>
    <nav className="workspace-mobile-bar" aria-label="Atalhos">
      {entries.filter((entry) => entry.mobile).map(navLink)}
      <button type="button" aria-controls="workspace-more" aria-expanded={more} onClick={() => setMore(!more)}>
        <Menu size={19} aria-hidden /><span>Mais</span>
      </button>
    </nav>
    <div className="workspace-extra" id="workspace-more" data-open={more}>
      <nav className="workspace-mobile-extra" aria-label="Mais módulos">{entries.filter((entry) => !entry.mobile).map(navLink)}</nav>
      <button title="Alternar tema" type="button" onClick={toggleTheme}>
        <Sun className="theme-sun" size={19} aria-hidden /><Moon className="theme-moon" size={19} aria-hidden /><span>Alternar tema</span>
      </button>
      <Link prefetch={false} href={`/cardapio/${slug}`} title="Cardápio público"><ArrowUpRight size={19} aria-hidden /><span>Cardápio público</span></Link>
    </div>
  </aside>;
}
