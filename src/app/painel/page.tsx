import { and, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { ArrowUpRight, Store } from "lucide-react";
import { db } from "@/lib/db";
import { mayEditMenu } from "@/lib/access";
import { billingAccounts, billingPlans, memberships, menuCategories, orders, products, tenantSettings, tenants } from "@/lib/schema";
import { requireUser } from "@/lib/session";
import { isPlatformAdmin } from "@/lib/platform-admin";
import { storeOpen } from "@/lib/store-hours";
import { RestaurantUnitForm } from "../forms";
import { logout } from "../actions";

export default async function Restaurants({ searchParams }: { searchParams: Promise<{ busca?: string }> }) {
  const userId = await requireUser();
  const query = (await searchParams).busca;
  const search = typeof query === "string" ? query.trim().slice(0, 100) : "";
  const restaurants = await db().select({
    slug: tenants.slug, name: tenants.tradeName, role: memberships.role,
    logo: tenantSettings.logoUrl, banner: tenantSettings.bannerUrl, hours: tenantSettings.serviceHours,
    whatsapp: tenantSettings.whatsapp, plan: billingPlans.name,
    products: sql<number>`(select count(*)::integer from ${products} where ${products.tenantId} = ${tenants.id} and not ${products.importWithdrawn})`,
    menu: sql<boolean>`exists (select 1 from ${products} where ${products.tenantId} = ${tenants.id} and ${products.isActive})`,
    categories: sql<boolean>`exists (select 1 from ${menuCategories} where ${menuCategories.tenantId} = ${tenants.id})`,
    today: sql<number | null>`case when ${memberships.role} in ('owner', 'manager') then
      (select count(*)::integer from ${orders} where ${orders.tenantId} = ${tenants.id}
        and ${orders.createdAt} >= (date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')) end`,
  }).from(memberships).innerJoin(tenants, eq(tenants.id, memberships.tenantId))
    .leftJoin(tenantSettings, eq(tenants.id, tenantSettings.tenantId))
    .leftJoin(billingAccounts, and(eq(billingAccounts.tenantId, tenants.id), eq(memberships.role, "owner")))
    .leftJoin(billingPlans, eq(billingPlans.key, billingAccounts.planKey))
    .where(eq(memberships.userId, userId)).orderBy(tenants.tradeName);
  const visible = restaurants.filter((item) => item.name.toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR")));

  return <section className="business-hub">
    <header className="hub-heading"><div><Store aria-hidden /><h1>Meus restaurantes</h1><p>Acesse e acompanhe seus estabelecimentos.</p></div>
      <div className="actions"><Link className="button" href="#nova-unidade">Novo restaurante</Link><form action={logout}><button className="button secondary">Sair</button></form></div></header>
    <div className="hub-tools">
      <form role="search"><label>Buscar restaurante<input name="busca" type="search" maxLength={100} defaultValue={search} /></label><button className="button secondary">Buscar</button></form>
      {isPlatformAdmin(userId) && <Link className="button secondary" href="/admin">Administração FoodFlow Pro</Link>}
    </div>
    {visible.length ? <ul className="hub-grid">{visible.map((item) => {
      const open = storeOpen(item.hours);
      const complete = [true, Boolean(item.logo || item.banner), Boolean(item.hours), item.categories, item.products > 0, item.menu].filter(Boolean).length;
      return <li className="hub-card" key={item.slug}>
        <div className="hub-cover">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {item.banner && <img src={item.banner} alt="" referrerPolicy="no-referrer" />}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {item.logo ? <img className="hub-logo" src={item.logo} alt="" referrerPolicy="no-referrer" /> : <Store className="hub-logo" aria-hidden />}
        </div>
        <div className="hub-card-body">
          <h2><Link href={`/painel/${item.slug}`}>{item.name}</Link></h2>
          <p>{open === null ? "Horário não configurado" : open ? "Aberto" : "Fechado"} · {item.menu ? "Cardápio publicado" : "Cardápio sem produtos publicados"}</p>
          <dl><div><dt>Produtos</dt><dd>{item.products}</dd></div>
            {item.today !== null && <div><dt>Pedidos hoje</dt><dd>{item.today}</dd></div>}
            {item.role === "owner" && <div><dt>Plano</dt><dd>{item.plan ?? "Sem plano vinculado"}</dd></div>}</dl>
          {mayEditMenu(item.role) && <label>Configuração · {complete} de 6 etapas<progress max={6} value={complete} /></label>}
          <p>{item.whatsapp ? "Contato WhatsApp cadastrado" : "Contato WhatsApp não cadastrado"}</p>
          <div className="actions"><Link className="button" href={`/painel/${item.slug}`}>Gerenciar <ArrowUpRight size={16} aria-hidden /></Link>
            <Link className="button secondary" href={`/cardapio/${item.slug}`}>Ver cardápio</Link>
            {mayEditMenu(item.role) && <Link href={`/painel/${item.slug}?secao=configuracoes`}>Editar estabelecimento</Link>}
            {item.role === "owner" && <Link href={`/painel/${item.slug}/planos`}>Consultar plano</Link>}</div>
        </div>
      </li>;
    })}</ul> : <p className="panel">{search ? "Nenhum restaurante corresponde à busca." : "Sua conta ainda não possui restaurantes vinculados."}</p>}
    {(!restaurants.length || restaurants.some((item) => item.role !== "owner")) && <details className="panel hub-invite">
      <summary>Entrar em uma equipe</summary><p>Compartilhe o código da sua conta com o proprietário.</p>
      <label>Código para entrar em uma equipe<input readOnly value={userId} /></label>
    </details>}
    <section className="panel hub-invite" id="nova-unidade"><h2>Nova unidade</h2><RestaurantUnitForm /></section>
  </section>;
}
