import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, Clock, PackageOpen, ReceiptText, ShoppingBag, TriangleAlert, Wallet, Sparkles, Palette, Camera, MessageCircle, CreditCard, Plus } from "lucide-react";
import { mayEditMenu } from "@/lib/access";
import { catalogIngredientCosts, catalogSalesInsights } from "@/lib/catalog-insights";
import { listCategories } from "@/lib/catalog";
import { listProducts, restaurantSettings } from "@/lib/menu";
import { listSmartBatches } from "@/lib/smart-import";
import { listMenuAssets, mediaAvailability } from "@/lib/media";
import { storeOpen } from "@/lib/store-hours";
import { formatPrice } from "@/lib/money";
import { restaurantOverview } from "@/lib/restaurant-overview";
import { workspaceAccess } from "./workspace-access";
import { MenuThemeEditor } from "../../menu-theme-editor";
import { CatalogCsvForm } from "../../catalog-csv-form";
import { BudgetSettings } from "../../budget-settings";
import { WhatsAppGuide } from "../../whatsapp-guide";
import { copyCatalogProduct, reorderCatalog } from "../../actions";
import { MercadoPagoSettings } from "../../mercado-pago-settings";
import { BrandingForm, CategoryForm, ProductForm, QuickProductForm, ServiceForm } from "../../forms";

export default async function RestaurantPanel({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ mercadoPago?: string; secao?: string }>;
}) {
  const { slug } = await params;
  const access = await workspaceAccess(slug);
  if (!access) notFound();
  const { secao, mercadoPago } = await searchParams;
  const canEdit = mayEditMenu(access.role);
  const owner = access.role === "owner";
  const base = `/painel/${slug}`;
  const section = canEdit ? secao ?? (mercadoPago ? "configuracoes" : undefined) : undefined;
  if (section === "guia") {
    const [products, settings, categories] = await Promise.all([
      listProducts(access.tenant.id), restaurantSettings(access.tenant.id), listCategories(access.tenant.id),
    ]);
    const steps = [
      { name: "Dados do restaurante", done: true },
      { name: "Identidade visual", done: Boolean(settings?.logoUrl || settings?.bannerUrl), href: base + "?secao=configuracoes" },
      { name: "Horários, entrega e retirada", done: Boolean(settings?.preparationMinutes && settings.serviceHours), href: base + "?secao=configuracoes" },
      { name: "Primeira categoria", done: categories.length > 0, href: base + "?secao=catalogo" },
      { name: "Primeiro produto", done: products.length > 0, href: base + "?secao=catalogo" },
      { name: "Publicação e QR Code", done: products.some((product) => product.isActive), href: `/cardapio/${slug}` },
    ];
    const completed = steps.filter((step) => step.done).length;
    return <><header className="workspace-page-heading"><h1>Guia de configuração</h1><p>{completed} de {steps.length} etapas concluídas</p></header>
      <section className="panel setup-guide"><progress aria-label="Progresso da configuração" max={steps.length} value={completed} />
        <ol>{steps.map((step) => <li key={step.name}><span>{step.done ? "Concluída" : "Pendente"}</span>
          {step.href ? <Link href={step.href}>{step.name}</Link> : <strong>{step.name}</strong>}</li>)}</ol>
        {owner && <Link href={base + "?secao=configuracoes"}>Configurar pagamentos sandbox</Link>}
      </section>
    </>;
  }
  if (section === "importar") {
    const history = await listSmartBatches(access.tenant.id);
    return <><header className="workspace-page-heading module-intro import-intro"><Sparkles aria-hidden /><h1>Smart Import</h1>
      <p>Revise produtos de planilhas, exportações, PDFs e fotos antes de importar.</p></header>
      <section className="panel"><div className="actions"><a href={base + "/catalogo.csv?modelo"}>Baixar modelo CSV</a>
        <a href={base + "/catalogo.csv"}>Exportar produtos</a></div><CatalogCsvForm slug={slug} history={history} /></section></>;
  }
  if (section === "tema") {
    const [settings, catalog] = await Promise.all([restaurantSettings(access.tenant.id), listProducts(access.tenant.id, true)]);
    return <><header className="workspace-page-heading module-intro"><Palette aria-hidden /><h1>Theme Studio</h1>
      <p>Edite a identidade do seu cardápio e confira a prévia antes de salvar.</p>
      <Link href={base + "?secao=configuracoes"}>Editar logotipo e banner</Link></header>
      <MenuThemeEditor slug={slug} name={access.tenant.tradeName} current={settings?.menuTheme} logo={settings?.logoUrl} banner={settings?.bannerUrl} samples={catalog.slice(0, 2).map((item) => ({ name: item.name, price: item.priceCents, image: item.photoUrls[0] ?? item.imageUrl }))} /></>;
  }
  if (section === "whatsapp") {
    const settings = await restaurantSettings(access.tenant.id);
    return <><header className="workspace-page-heading module-intro"><MessageCircle aria-hidden /><h1>Central WhatsApp</h1></header>
    <WhatsAppGuide slug={slug} name={access.tenant.tradeName} contact={settings?.whatsapp} />
    {owner && <BudgetSettings slug={slug} tenantId={access.tenant.id} />}
  </>;
  }
  if (section === "configuracoes") {
    const [settings, assets] = await Promise.all([restaurantSettings(access.tenant.id), listMenuAssets(access.tenant.id)]);
    const gallery = assets.map(({ id, url, createdAt }) => ({ id, url, createdAt }));
    return <><header className="workspace-page-heading"><h1>Configurações</h1></header>
      <section className="panel branding-panel"><h2>Identidade visual e contato</h2><BrandingForm slug={slug} settings={settings} gallery={gallery} /></section>
      <MenuThemeEditor slug={slug} name={access.tenant.tradeName} current={settings?.menuTheme} logo={settings?.logoUrl} banner={settings?.bannerUrl} />
      <section className="panel branding-panel"><h2>Horários e entrega</h2><ServiceForm slug={slug} settings={settings} /></section>
      <WhatsAppGuide slug={slug} name={access.tenant.tradeName} />
      {owner && <BudgetSettings slug={slug} tenantId={access.tenant.id} />}
      {owner && <MercadoPagoSettings slug={slug} tenantId={access.tenant.id} result={mercadoPago} />}
    </>;
  }
  if (section !== "catalogo") {
    const [overview, sales] = canEdit ? await Promise.all([restaurantOverview(access.tenant.id), catalogSalesInsights(access.tenant.id)]) : [null, null];
    const settings = await restaurantSettings(access.tenant.id);
    const open = storeOpen(settings?.serviceHours);
    const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "full", timeZone: "America/Sao_Paulo" }).format(new Date());
    return <>
      <header className="workspace-page-heading overview-heading premium-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="premium-hero-image" src={settings?.bannerUrl ?? "/premium-kitchen.webp"} alt="" referrerPolicy="no-referrer" />
        <div className="premium-hero-content"><p>{date}</p><h1>{access.tenant.tradeName}</h1>
          {open !== null && <p className="service-state" data-open={open}>{open ? "Aberto agora" : "Fechado agora"}</p>}
          <Link className="button" href={`/cardapio/${slug}`}>Ver cardápio <ArrowUpRight size={17} aria-hidden /></Link>
        </div>
      </header>
      {overview ? <>
        <section className="premium-shortcuts" aria-label="Ações do restaurante">
          {[
            { title: "Cadastrar produto", href: base + "/catalogo/novo", icon: Plus },
            { title: "Smart Import", href: base + "?secao=importar", icon: Sparkles },
            { title: "Theme Studio", href: base + "?secao=tema", icon: Palette },
            { title: "Mídia e galeria", href: base + "/imagens", icon: Camera },
            { title: "WhatsApp", href: base + "?secao=whatsapp", icon: MessageCircle },
            ...(owner ? [{ title: "Mercado Pago", href: base + "/pagamentos", icon: CreditCard }] : []),
          ].map(({ title, href, icon: Icon }) => <Link key={title} href={href}><Icon size={21} aria-hidden /><strong>{title}</strong><ArrowUpRight size={15} aria-hidden /></Link>)}
        </section>
        <section aria-label="Resumo da operação" className="overview-metrics">
          <article className="overview-metric overview-metric-primary"><Wallet size={21} aria-hidden /><p>Confirmado hoje</p><strong>{formatPrice(overview.today)}</strong><small>{overview.paidToday} {overview.paidToday === 1 ? "pedido pago hoje" : "pedidos pagos hoje"}</small></article>
          <article className="overview-metric"><ShoppingBag size={21} aria-hidden /><p>Pedidos registrados</p><strong>{overview.orderCount}</strong><small>Desde o início da operação</small></article>
          <article className="overview-metric"><ReceiptText size={21} aria-hidden /><p>Ticket médio hoje</p><strong>{overview.paidToday ? formatPrice(Math.round(overview.today / overview.paidToday)) : "—"}</strong><small>Sobre pedidos pagos hoje</small></article>
          <article className="overview-metric"><Clock size={21} aria-hidden /><p>Em preparação</p><strong>{overview.preparing}</strong><small>Pedidos na cozinha</small></article>
        </section>
        <div className="overview-panels">
          <section className="panel overview-finance"><h2>Faturamento e pagamentos</h2><p>Pagamentos aprovados por data de confirmação, em São Paulo.</p>
            {overview.daily.some((day) => day.cents > 0) ?
              <ol className="premium-chart" aria-label="Faturamento confirmado nos últimos sete dias">{overview.daily.map(({ day, cents }) =>
                <li key={day}><span className="chart-track"><span style={{ height: `${100 * cents / Math.max(...overview.daily.map((point) => point.cents))}%` }} /></span>
                  <small>{day}</small><span className="chart-value">{formatPrice(cents)}</span></li>)}</ol>
              : <p>Sem vendas confirmadas nos últimos sete dias.</p>}
            <dl><div><dt>Semana atual</dt><dd>{formatPrice(overview.week)}</dd></div><div><dt>Semana anterior completa</dt><dd>{formatPrice(overview.previousWeek)}</dd></div>
              <div><dt>Mês atual</dt><dd>{formatPrice(overview.month)}</dd></div><div><dt>Pagamentos pendentes</dt><dd>{formatPrice(overview.pending)}</dd></div></dl>
          </section>
          <section className="panel overview-alerts"><TriangleAlert size={23} aria-hidden /><h2>Estoque crítico</h2>
            {overview.critical.length ? <ul>{overview.critical.map((ingredient) => <li key={ingredient.id}>{ingredient.name}</li>)}</ul>
              : <p>Nenhum ingrediente abaixo do estoque mínimo.</p>}
            <Link href={base + "/estoque"}>Gerenciar estoque <ArrowUpRight size={16} aria-hidden /></Link>
          </section>
        </div>
        <div className="overview-panels">
          <section className="panel overview-finance"><h2>Mais vendidos no mês</h2>
            {overview.popular.length ? <dl>{overview.popular.map((product) =>
              <div key={product.id}><dt>{product.name}</dt><dd>{product.quantity} un.</dd></div>)}</dl>
              : <p>As vendas confirmadas deste mês aparecem aqui.</p>}
          </section>
          <section className="panel overview-finance"><h2>Ingredientes no mês</h2>
            <dl><div><dt>Compras registradas</dt><dd>{formatPrice(overview.purchases)}</dd></div>
              <div><dt>Registros de desperdício</dt><dd>{overview.wastes}</dd></div></dl>
          </section>
        </div>
        {sales && <div className="overview-panels">
          <section className="panel overview-finance"><h2>Vendas por categoria</h2><p>Unidades pagas no mês, pela categoria atual do produto.</p>
            {sales.categories.length ? <dl>{sales.categories.map((row, index) => <div key={index}><dt>{row.name}</dt><dd>{row.units} un.</dd></div>)}</dl>
              : <p>Sem vendas confirmadas no período.</p>}
          </section>
          <section className="panel overview-finance"><h2>Sugestões de combos</h2><p>Produtos comprados juntos em pelo menos dois pedidos pagos no mês.</p>
            {sales.pairs.length ? <dl>{sales.pairs.map((pair, index) => <div key={index}><dt>{pair.first} + {pair.second}</dt><dd>{pair.orders} pedidos</dd></div>)}</dl>
              : <p>As sugestões aparecem quando houver compras em conjunto suficientes.</p>}
          </section>
        </div>}
        <section className="overview-guide panel"><div><h2>Configuração do restaurante</h2><p>Organize a identidade, os horários e o primeiro cardápio.</p></div>
          <Link className="button secondary" href={base + "?secao=guia"}>Acompanhar configuração</Link></section>
      </> : <section className="panel"><h2>Visão geral</h2><p>Abra os módulos disponíveis para sua função pelo menu.</p></section>}
    </>;
  }

  const [products, categories, assets, ingredientCosts, importHistory] = await Promise.all([listProducts(access.tenant.id), listCategories(access.tenant.id), listMenuAssets(access.tenant.id), catalogIngredientCosts(access.tenant.id), listSmartBatches(access.tenant.id)]);
  const gallery = assets.map(({ id, url, createdAt }) => ({ id, url, createdAt }));
  const media = mediaAvailability();
  const uploadUnavailable = media.available ? undefined : media.detail;
  return <>
    <header className="workspace-page-heading"><h1>Produtos e categorias</h1><p>Organize o catálogo e prepare novos produtos para o cardápio.</p></header>
    <div className="panel-grid">
      <section className="panel"><h2>Produtos</h2>
        {products.length ? <ul className="product-list">{products.map((product) => {
          const cost = ingredientCosts.get(product.id);
          const margin = cost === undefined ? undefined : (product.priceCents - cost) * 100 / product.priceCents;
          return <li key={product.id} className="admin-product">
            <div className="heading"><span>{product.name}{!product.isActive && " · Não publicado"}</span><strong>{formatPrice(product.priceCents)}</strong></div>
            {cost !== undefined && <small className={margin! < 0 ? "error" : undefined}>
              Ingredientes {formatPrice(cost)} por porção · Margem sobre ingredientes {margin!.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%
            </small>}
            <form className="catalog-move" action={reorderCatalog.bind(null, slug, "produto", product.id)}>
              <button type="submit" name="direction" value="up" className="button secondary" aria-label={`Subir produto ${product.name}`}>↑</button>
              <button type="submit" name="direction" value="down" className="button secondary" aria-label={`Descer produto ${product.name}`}>↓</button>
            </form>
            <Link href={base + "/rentabilidade?produto=" + product.id}>Simular preço e custos</Link>
            {canEdit && <details><summary>Editar {product.name}</summary>
              <QuickProductForm key={`${product.priceCents}-${product.isActive}`} slug={slug} product={product} />
              <ProductForm key={JSON.stringify(product)} slug={slug} product={product} categories={categories} gallery={gallery} uploadUnavailable={uploadUnavailable} />
              <form action={copyCatalogProduct.bind(null, slug, product.id)}><button className="button secondary">Duplicar como rascunho</button></form>
            </details>}
          </li>;
        })}</ul>
          : <div className="empty"><PackageOpen size={30} aria-hidden /><p>Nenhum produto cadastrado.</p></div>}
      </section>
      {mayEditMenu(access.role) && <section className="panel" id="novo-produto"><h2>Novo produto</h2><ProductForm slug={slug} categories={categories} gallery={gallery} uploadUnavailable={uploadUnavailable} /></section>}
    </div>
    {canEdit && <section className="panel branding-panel">
      <h2>Smart Import</h2>
      <div className="actions"><a href={`/painel/${slug}/catalogo.csv?modelo`}>Baixar modelo CSV</a><a href={`/painel/${slug}/catalogo.csv`}>Exportar produtos</a></div>
      <CatalogCsvForm slug={slug} history={importHistory} />
    </section>}
    {canEdit && <section className="panel branding-panel" id="categorias"><h2>Categorias</h2>
      <ol className="category-order">{categories.map((category) => <li key={category.id}>
        <span>{category.parentId ? `${categories.find((parent) => parent.id === category.parentId)?.name ?? ""} / ` : ""}{category.name}</span>
        <form className="catalog-move" action={reorderCatalog.bind(null, slug, "categoria", category.id)}>
          <button type="submit" name="direction" value="up" className="button secondary" aria-label={`Subir categoria ${category.name}`}>↑</button>
          <button type="submit" name="direction" value="down" className="button secondary" aria-label={`Descer categoria ${category.name}`}>↓</button>
        </form>
      </li>)}</ol>
      <CategoryForm slug={slug} categories={categories} />
    </section>}
  </>;
}
