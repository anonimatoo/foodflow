import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ArrowLeft, Camera, Package } from "lucide-react";
import { mayEditMenu } from "@/lib/access";
import { listCategories } from "@/lib/catalog";
import { db } from "@/lib/db";
import { listMenuAssets, mediaAvailability } from "@/lib/media";
import { formatPrice } from "@/lib/money";
import { products } from "@/lib/schema";
import { ProductForm, QuickProductForm } from "../../../../forms";
import { copyCatalogProduct } from "../../../../actions";
import { workspaceAccess } from "../../workspace-access";

export default async function ProductEditor({ params }: { params: Promise<{ slug: string; produto: string }> }) {
  const { slug, produto } = await params;
  const access = await workspaceAccess(slug);
  if (!access || !mayEditMenu(access.role)) notFound();
  const creating = produto === "novo";
  if (!creating && !z.uuid().safeParse(produto).success) notFound();
  const tenantId = access.tenant.id;
  const [rows, categories, assets] = await Promise.all([
    creating ? [] : db().select().from(products).where(and(eq(products.tenantId, tenantId), eq(products.id, produto))).limit(1),
    listCategories(tenantId), listMenuAssets(tenantId),
  ]);
  const product = rows[0];
  if (!creating && (!product || product.importWithdrawn)) notFound();
  const gallery = assets.map(({ id, url, createdAt }) => ({ id, url, createdAt }));
  const media = mediaAvailability();
  const base = `/painel/${slug}`;
  const photo = product?.photoUrls[0] ?? product?.imageUrl;
  return <>
    <header className="workspace-page-heading module-intro"><Package aria-hidden /><h1>{product ? `Editar ${product.name}` : "Novo produto"}</h1>
      <Link href={base + "/catalogo"}><ArrowLeft size={16} aria-hidden />Voltar ao catálogo</Link></header>
    <section className="panel product-editor">
      {product && <aside className="product-editor-snapshot" aria-label="Estado salvo do produto">
        <div className="catalog-photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photo ? <img src={photo} alt="" referrerPolicy="no-referrer" /> : <Camera aria-hidden />}
        </div>
        <h2>{product.name}</h2><p>{formatPrice(product.priceCents)} · {product.isActive ? "Publicado" : "Rascunho"}</p>
        {product.description && <p>{product.description}</p>}
        <Link href={base + "/previa"}>Abrir prévia do catálogo</Link>
      </aside>}
      <ProductForm slug={slug} product={product} categories={categories} gallery={gallery} tabbed
        uploadUnavailable={media.available ? undefined : media.detail} />
    </section>
    {product && <section className="panel product-tools"><h2>Ações do produto</h2>
      <QuickProductForm key={`${product.priceCents}-${product.isActive}`} slug={slug} product={product} />
      <div className="actions"><Link href={base + "/rentabilidade?produto=" + product.id}>Simular preço e custos</Link>
        <Link href={base + "/estoque"}>Gerenciar fichas técnicas</Link>
        <form action={copyCatalogProduct.bind(null, slug, product.id)}><button className="button secondary">Duplicar como rascunho</button></form></div>
    </section>}
  </>;
}
