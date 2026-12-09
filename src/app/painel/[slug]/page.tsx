import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, PackageOpen } from "lucide-react";
import { mayEditMenu, restaurantAccess } from "@/lib/access";
import { listCategories } from "@/lib/catalog";
import { mayUseKitchen } from "@/lib/kitchen";
import { listProducts, restaurantSettings } from "@/lib/menu";
import { formatPrice } from "@/lib/money";
import { requireUser } from "@/lib/session";
import { CatalogCsvForm } from "../../catalog-csv-form";
import { BudgetSettings } from "../../budget-settings";
import { WhatsAppGuide } from "../../whatsapp-guide";
import { copyCatalogProduct } from "../../actions";
import { MercadoPagoSettings } from "../../mercado-pago-settings";
import { BrandingForm, CategoryForm, ProductForm, QuickProductForm, ServiceForm } from "../../forms";

export default async function RestaurantPanel({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ mercadoPago?: string }> }) {
  const { slug } = await params;
  const access = await restaurantAccess(await requireUser(), slug);
  if (!access) notFound();

  const [products, settings, categories] = await Promise.all([listProducts(access.tenant.id), restaurantSettings(access.tenant.id), listCategories(access.tenant.id)]);
  const canEdit = mayEditMenu(access.role);
  return <>
    <section className="heading restaurant-heading">
      <div><Link href="/painel">Meus restaurantes</Link><h1>{access.tenant.tradeName}</h1></div>
      <div className="actions">
        {mayUseKitchen(access.role) && <Link className="button secondary" href={`/painel/${slug}/cozinha`}>Painel da cozinha</Link>}
        {canEdit && <Link className="button secondary" href={`/painel/${slug}/previa`}>Prévia do catálogo</Link>}
        {canEdit && <Link className="button secondary" href={`/painel/${slug}/rentabilidade`}>Rentabilidade</Link>}
        {canEdit && <Link className="button secondary" href={`/painel/${slug}/estoque`}>Estoque e fichas</Link>}
        {access.role === "owner" && <Link className="button secondary" href={`/painel/${slug}/equipe`}>Equipe</Link>}
        {access.role === "owner" && <Link className="button secondary" href={`/painel/${slug}/impressao`}>Impressão</Link>}
        {access.role === "owner" && <Link className="button secondary" href={`/painel/${slug}/pagamentos`}>Pagamentos de teste</Link>}
        {access.role === "owner" && <Link className="button secondary" href={`/painel/${slug}/planos`}>Planos e configurações</Link>}
        {canEdit && <Link className="button secondary" href={`/painel/${slug}/imagens`}>Galeria de imagens</Link>}
        <Link className="button secondary" href={`/cardapio/${slug}`}>Ver cardápio <ExternalLink size={16} aria-hidden /></Link>
      </div>
    </section>
    <div className="panel-grid">
      <section className="panel"><h2>Produtos</h2>
        {products.length ? <ul className="product-list">{products.map((product) =>
          <li key={product.id} className="admin-product">
            <div className="heading"><span>{product.name}{!product.isActive && " · Não publicado"}</span><strong>{formatPrice(product.priceCents)}</strong></div>
            {canEdit && <details><summary>Editar {product.name}</summary>
              <QuickProductForm key={`${product.priceCents}-${product.isActive}`} slug={slug} product={product} />
              <ProductForm key={JSON.stringify(product)} slug={slug} product={product} categories={categories} />
              <form action={copyCatalogProduct.bind(null, slug, product.id)}><button className="button secondary">Duplicar como rascunho</button></form>
            </details>}
          </li>)}</ul>
          : <div className="empty"><PackageOpen size={30} aria-hidden /><p>Nenhum produto cadastrado.</p></div>}
      </section>
      {mayEditMenu(access.role) && <section className="panel"><h2>Novo produto</h2><ProductForm slug={slug} categories={categories} /></section>}
    </div>
    {canEdit && <section className="panel branding-panel">
      <h2>Importar e exportar produtos</h2>
      <div className="actions"><a href={`/painel/${slug}/catalogo.csv?modelo`}>Baixar modelo CSV</a><a href={`/painel/${slug}/catalogo.csv`}>Exportar produtos</a></div>
      <CatalogCsvForm slug={slug} />
    </section>}
    {canEdit && <section className="panel branding-panel"><h2>Categorias</h2><CategoryForm slug={slug} categories={categories} /></section>}
    {mayEditMenu(access.role) && <section className="panel branding-panel"><h2>Identidade visual e contato</h2><BrandingForm slug={slug} settings={settings} /></section>}
    {canEdit && <section className="panel branding-panel"><h2>Horários e entrega</h2><ServiceForm slug={slug} settings={settings} /></section>}
    {canEdit && <WhatsAppGuide slug={slug} />}
    {access.role === "owner" && <BudgetSettings slug={slug} tenantId={access.tenant.id} />}
    {access.role === "owner" && <MercadoPagoSettings slug={slug} tenantId={access.tenant.id} result={(await searchParams).mercadoPago} />}
  </>;
}
