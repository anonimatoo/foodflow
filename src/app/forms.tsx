"use client";

import type { menuCategories, products } from "@/lib/schema";
import { promotionPickerValue, weekdays } from "@/lib/store-hours";
import { PhotoUpload } from "./painel/[slug]/imagens/forms";
import { useActionState, useRef, useState } from "react";
import { Eye, EyeOff, Mail } from "lucide-react";
import { addCategory, login, register, registerTeamAccount, registerUnit, saveBranding, saveQuickProduct, saveService, updateCatalogProduct } from "./actions";

function RestaurantProfileFields() {
  return <>
      <label>Nome fantasia<input name="tradeName" required maxLength={100} /></label>
      <label>Razão social<input name="legalName" required maxLength={150} /></label>
      <label>CNPJ<input name="cnpj" required inputMode="numeric" maxLength={20} /></label>
      <label>Endereço do cardápio<input name="slug" required minLength={3} maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="meu-restaurante" /></label>
  </>;
}

export function RestaurantUnitForm() {
  const [state, action, pending] = useActionState(registerUnit, {});
  return <form action={action} className="form">
    <RestaurantProfileFields />
    {state.error && <p className="error" role="alert">{state.error}</p>}
    <button className="button" disabled={pending}>{pending ? "Cadastrando…" : "Cadastrar unidade"}</button>
  </form>;
}

export function AccountForm({ mode = "login" }: { mode?: "login" | "restaurant" | "team" }) {
  const submit = { login, restaurant: register, team: registerTeamAccount }[mode];
  const label = { login: "Entrar", restaurant: "Cadastrar restaurante", team: "Criar conta de equipe" }[mode];
  const signup = mode !== "login";
  const [showPassword, setShowPassword] = useState(false);
  const [state, action, pending] = useActionState(submit, {});
  return <form action={action} className="form">
    {mode === "restaurant" && <RestaurantProfileFields />}
    <label>E-mail<span className="auth-email"><Mail size={17} aria-hidden /><input name="email" type="email" required maxLength={254} autoComplete="email" /></span></label>
    <div className="form"><label>Senha{signup && <small>Use pelo menos 12 caracteres.</small>}
      <input name="password" type={showPassword ? "text" : "password"} required minLength={12} maxLength={128} autoComplete={signup ? "new-password" : "current-password"} /></label>
      <button className="password-toggle" type="button" aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"} onClick={() => setShowPassword(!showPassword)}>
        {showPassword ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}
      </button>
    </div>
    {state.error && <p className="error" role="alert">{state.error}</p>}
    <button className="button" disabled={pending}>{pending ? "Aguarde…" : label}</button>
  </form>;
}

type Category = typeof menuCategories.$inferSelect;
type Product = typeof products.$inferSelect;

function priceValue(cents?: number | null) {
  return cents == null ? "" : (cents / 100).toFixed(2).replace(".", ",");
}

type GalleryImage = { id: string; url: string; createdAt: Date };

function ImageField({ name, label, current, gallery }: {
  name: string; label: string; current?: string | null; gallery: GalleryImage[];
}) {
  const input = useRef<HTMLInputElement>(null);
  return <fieldset className="promotion-fields">
    <legend>{label}</legend>
    {gallery.length > 0 && <label>Escolher da galeria
      <select defaultValue={gallery.some((image) => image.url === current) ? current ?? "" : ""} onChange={(event) => {
        if (input.current) input.current.value = event.target.value;
      }}>
        <option value="">Nenhuma imagem da galeria</option>
        {gallery.map((image, index) => <option key={image.id} value={image.url}>
          {new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(image.createdAt)} · Imagem {gallery.length - index}
        </option>)}
      </select>
    </label>}
    <details open={gallery.length === 0}>
      <summary>Usar endereço de imagem</summary>
      <label>URL HTTPS<input ref={input} name={name} type="url" maxLength={1024} defaultValue={current ?? ""} /></label>
    </details>
  </fieldset>;
}

function ProductPhotos({ slug, product, gallery: existingGallery, uploadUnavailable, onUploadBusy }: {
  slug: string; product?: Product; gallery: GalleryImage[]; uploadUnavailable?: string; onUploadBusy: (busy: boolean) => void;
}) {
  const [uploaded, setUploaded] = useState<GalleryImage[]>([]);
  const gallery = [...existingGallery, ...uploaded.filter((asset) => !existingGallery.some((existing) => existing.id === asset.id))];
  const [ordered, setOrdered] = useState(() => {
    const urls = product?.photoUrls.length ? product.photoUrls : [product?.imageUrl];
    return urls.flatMap((url) => gallery.find((image) => image.url === url)?.id ?? []);
  });
  const [choice, setChoice] = useState("");
  const legacy = gallery.some((image) => image.url === product?.imageUrl) ? "" : product?.imageUrl ?? "";
  function move(from: number, to: number) {
    setOrdered((previous) => {
      const next = [...previous];
      const [id] = next.splice(from, 1);
      next.splice(to, 0, id);
      return next;
    });
  }
  return <fieldset className="promotion-fields">
    <legend>Fotos do produto</legend>
    <details>
      <summary className="button secondary">Adicionar fotografias</summary>
      <PhotoUpload slug={slug} unavailable={uploadUnavailable} limit={6 - ordered.length} onBusy={onUploadBusy} onUploaded={(photo) => {
        setUploaded((current) => [...current, photo]);
        setOrdered((current) => [...current, photo.id].slice(0, 6));
      }} />
    </details>
    <input type="hidden" name="photoOrder" value="1" />
    {ordered.map((id) => <input key={id} type="hidden" name="photoId" value={id} />)}
    {gallery.length > 0 && <>
      <ol className="product-photo-list">{ordered.map((id, index) => {
        const image = gallery.find((entry) => entry.id === id);
        return image && <li key={id}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image.url} alt="" loading="lazy" referrerPolicy="no-referrer" />
          <div>
            <strong>{index === 0 ? "Foto principal" : `Foto ${index + 1}`}</strong>
            <div className="actions">
              {index > 0 && <button className="button secondary" type="button" onClick={() => move(index, 0)}>Tornar principal</button>}
              <button className="button secondary" type="button" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label={`Subir foto ${index + 1}`}>Subir</button>
              <button className="button secondary" type="button" disabled={index === ordered.length - 1} onClick={() => move(index, index + 1)} aria-label={`Descer foto ${index + 1}`}>Descer</button>
              <button className="button secondary" type="button" onClick={() => setOrdered((previous) => previous.filter((item) => item !== id))} aria-label={`Remover foto ${index + 1} do produto`}>Remover</button>
            </div>
          </div>
        </li>;
      })}</ol>
      <label>Escolher da galeria<select value={choice} onChange={(event) => setChoice(event.target.value)}>
        <option value="">Selecione uma foto</option>
        {gallery.filter((image) => !ordered.includes(image.id)).map((image) =>
          <option key={image.id} value={image.id}>{image.url.split("/").at(-1)?.slice(0, 24)} · {new Intl.DateTimeFormat("pt-BR").format(image.createdAt)}</option>)}
      </select></label>
      <button className="button secondary" type="button" disabled={!choice || ordered.length >= 6} onClick={() => {
        setOrdered((previous) => [...previous, choice]); setChoice("");
      }}>Adicionar foto</button>
      <small>{ordered.length} de 6 fotos. A primeira aparece na lista do cardápio.</small>
    </>}
    <details open={!gallery.length}>
      <summary>Usar imagem externa</summary>
      <label>URL HTTPS<input name="imageUrl" type="url" maxLength={1024} defaultValue={legacy} /></label>
    </details>
  </fieldset>;
}

export function ProductForm({ slug, categories, product, gallery = [], uploadUnavailable, tabbed = false }: { slug: string; categories: Category[]; product?: Product; gallery?: GalleryImage[]; uploadUnavailable?: string; tabbed?: boolean }) {
  const sections = ["Geral", "Fotografias", "Ingredientes e opções", "Preço e estoque", "Promoções"];
  const [tab, setTab] = useState(0);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [photoReset, setPhotoReset] = useState(0);
  const [state, action, pending] = useActionState(async (previous: Parameters<typeof updateCatalogProduct>[2], form: FormData) => {
    const result = await updateCatalogProduct(slug, product?.id ?? null, previous, form);
    if (result.message && !product) setPhotoReset((version) => version + 1);
    return result;
  }, {});
  return <form action={action} className="form premium-product-form" noValidate={tabbed} onSubmit={(event) => {
    if (uploadBusy) {
      event.preventDefault();
      return;
    }
    if (!tabbed) return;
    const invalid = event.currentTarget.querySelector<HTMLInputElement>("input:invalid, textarea:invalid, select:invalid");
    if (!invalid) return;
    event.preventDefault();
    const section = invalid.closest<HTMLElement>("[data-editor-section]");
    if (section?.dataset.editorSection) setTab(Number(section.dataset.editorSection));
    requestAnimationFrame(() => { invalid.focus(); invalid.reportValidity(); });
  }}>
    {tabbed && <nav aria-label="Seções do produto" className="product-tabs">
      {sections.map((section, index) => <button key={section} type="button" className="button secondary" aria-pressed={tab === index}
        onClick={() => setTab(index)}>{section}</button>)}
    </nav>}
    <fieldset className="promotion-fields" data-editor-section="0" hidden={tabbed && tab !== 0}><legend>Informações principais</legend>
    <label>Nome<input name="name" required minLength={2} maxLength={100} defaultValue={product?.name} /></label>
    <label>Descrição<textarea name="description" maxLength={500} rows={3} defaultValue={product?.description} /></label>
    </fieldset>
    <div data-editor-section="1" hidden={tabbed && tab !== 1}><ProductPhotos key={photoReset} slug={slug} product={product} gallery={gallery} uploadUnavailable={uploadUnavailable} onUploadBusy={setUploadBusy} /></div>
    <fieldset className="promotion-fields" data-editor-section="2" hidden={tabbed && tab !== 2}><legend>Receita e opções</legend>
    <label>Ingredientes<textarea name="ingredients" maxLength={500} rows={2} defaultValue={product?.ingredients} /></label>
    <label>Opções, tamanhos, sabores e adicionais
      <small>Uma opção por linha. Use escolha | Tamanho | Grande | 5,00 para uma escolha obrigatória por grupo, ou adicional | Extras | Queijo | 3,00 para adicionais opcionais.</small>
      <textarea aria-label="Opções, tamanhos, sabores e adicionais" name="optionGroups" maxLength={5000} rows={3} defaultValue={product?.optionGroups.flatMap((group) => group.choices.map((choice) =>
        [group.kind === "choice" ? "escolha" : "adicional", group.name, choice.label, priceValue(choice.surchargeCents)].join(" | "),
      )).join("\n")} />
    </label>
    <label>Itens inclusos no combo<small>Um componente por linha. Controle o estoque pelo próprio combo.</small>
      <textarea name="comboItems" maxLength={1000} rows={2} defaultValue={product?.comboItems.join("\n")} />
    </label>
    </fieldset>
    <fieldset className="promotion-fields" data-editor-section="3" hidden={tabbed && tab !== 3}><legend>Preço e estoque</legend>
    <label>Preço em reais<input name="price" inputMode="decimal" placeholder="32,90" required defaultValue={priceValue(product?.priceCents)} /></label>
    <label>Categoria<select aria-label="Categoria" name="categoryId" defaultValue={product?.categoryId ?? ""}>
      <option value="">Sem categoria</option>
      {categories.map((cat) => <option key={cat.id} value={cat.id}>{cat.parentId ? `${categories.find((parent) => parent.id === cat.parentId)?.name} / ` : ""}{cat.name}</option>)}
    </select></label>
    <label>Posição no cardápio<input type="number" name="sortOrder" min={0} max={10000} defaultValue={product?.sortOrder ?? 0} /></label>
    <label>Estoque<small>Deixe em branco para disponibilidade sem limite de unidades.</small><input type="number" name="stock" min={0} max={999999} defaultValue={product?.stock ?? ""} /></label>
    <label className="check-label"><input name="isActive" type="checkbox" defaultChecked={product?.isActive ?? true} /> Publicar produto</label>
    <label className="check-label"><input name="featured" type="checkbox" defaultChecked={product?.featured} /> Destacar no cardápio</label>
    </fieldset>
    <fieldset className="promotion-fields" data-editor-section="4" hidden={tabbed && tab !== 4}><legend>Promoção agendada</legend>
      <label>Preço promocional<input name="promotionalPrice" inputMode="decimal" defaultValue={priceValue(product?.promotionalPriceCents)} /></label>
      <label>Início (horário de São Paulo)<input type="datetime-local" step="1" name="promoStartsAt" defaultValue={promotionPickerValue(product?.promoStartsAt)} /></label>
      <label>Fim (horário de São Paulo)<input type="datetime-local" step="1" name="promoEndsAt" defaultValue={promotionPickerValue(product?.promoEndsAt)} /></label>
    </fieldset>
    {state.error && <p className="error" role="alert">{state.error}</p>}
    {state.message && <p role="status">{state.message}</p>}
    <button className="button" disabled={pending || uploadBusy}>{pending ? "Salvando…" : product ? "Salvar produto" : "Cadastrar produto"}</button>
    {!product?.isActive && <button className="button secondary" name="preview" value="draft" disabled={pending || uploadBusy}>Salvar rascunho e abrir prévia</button>}
  </form>;
}

export function CategoryForm({ slug, categories }: { slug: string; categories: Category[] }) {
  const [state, action, pending] = useActionState(addCategory.bind(null, slug), {});
  return <form action={action} className="form">
    <label>Nome da categoria<input name="name" required minLength={2} maxLength={80} /></label>
    <label>Categoria principal<select name="parentId"><option value="">Nenhuma</option>
      {categories.filter((cat) => !cat.parentId).map((cat) => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
    </select></label>
    <label>Posição da categoria<input type="number" name="sortOrder" min={0} max={10000} defaultValue={0} /></label>
    {state.error && <p className="error" role="alert">{state.error}</p>}
    {state.message && <p role="status">{state.message}</p>}
    <button className="button" disabled={pending}>Criar categoria</button>
  </form>;
}

export function QuickProductForm({ slug, product }: { slug: string; product: Product }) {
  const [state, action, pending] = useActionState(saveQuickProduct.bind(null, slug, product.id), {});
  return <form action={action} className="form">
    <label>Preço rápido de {product.name}<input name="price" inputMode="decimal" defaultValue={priceValue(product.priceCents)} required /></label>
    <label className="check-label"><input name="isActive" type="checkbox" defaultChecked={product.isActive} /> Disponível no cardápio</label>
    {state.error && <p className="error" role="alert">{state.error}</p>}
    {state.message && <p role="status">{state.message}</p>}
    <button className="button secondary" disabled={pending}>Atualizar preço e publicação</button>
  </form>;
}

export function BrandingForm({ slug, settings, gallery = [] }: {
  slug: string;
  gallery?: GalleryImage[];
  settings?: { logoUrl: string | null; bannerUrl: string | null; brandColor: string; whatsapp: string | null };
}) {
  const [state, action, pending] = useActionState(saveBranding.bind(null, slug), {});
  return <form action={action} className="form">
    <ImageField name="logoUrl" label="Logotipo" current={settings?.logoUrl} gallery={gallery} />
    <ImageField name="bannerUrl" label="Banner" current={settings?.bannerUrl} gallery={gallery} />
    <label>Cor da marca<input name="brandColor" type="color" defaultValue={settings?.brandColor ?? "#047857"} /></label>
    <label>WhatsApp público<small>Use o formato +55, DDD e número. Deixe em branco para ocultar.</small>
      <input name="whatsapp" type="tel" defaultValue={settings?.whatsapp ?? ""} maxLength={24} /></label>
    {state.error && <p className="error" role="alert">{state.error}</p>}
    {state.message && <p role="status">{state.message}</p>}
    <button className="button" disabled={pending}>{pending ? "Salvando…" : "Salvar identidade visual"}</button>
  </form>;
}

export function ServiceForm({ slug, settings }: {
  slug: string;
  settings?: { preparationMinutes: number | null; deliveryFeeCents: number | null; minimumCents: number;
    serviceHours: { days: number[]; opening: string; closing: string } | null };
}) {
  const [state, action, pending] = useActionState(saveService.bind(null, slug), {});
  return <form className="form" action={action}>
    <fieldset className="promotion-fields"><legend>Dias de atendimento</legend>
      <div className="actions">{weekdays.map((day, index) => <label key={day} className="check-label">
        <input name="day" type="checkbox" value={index} defaultChecked={settings?.serviceHours?.days.includes(index)} /> {day}
      </label>)}</div>
      <label>Abre às<input name="opening" type="time" defaultValue={settings?.serviceHours?.opening} /></label>
      <label>Fecha às<input name="closing" type="time" defaultValue={settings?.serviceHours?.closing} /></label>
      <small>Horário de Brasília. Se fechar depois da meia-noite, informe o horário do dia seguinte.</small>
    </fieldset>
    <label>Preparo estimado em minutos<input name="preparationMinutes" type="number" min={1} max={720} defaultValue={settings?.preparationMinutes ?? ""} /></label>
    <label>Taxa de entrega em reais<small>Deixe em branco para oferecer somente retirada.</small><input name="deliveryFee" inputMode="decimal" defaultValue={priceValue(settings?.deliveryFeeCents)} /></label>
    <label>Pedido mínimo em reais<input name="minimum" inputMode="decimal" required defaultValue={priceValue(settings?.minimumCents ?? 0)} /></label>
    {state.error && <p className="error" role="alert">{state.error}</p>}
    {state.message && <p role="status">{state.message}</p>}
    <button className="button" disabled={pending}>Salvar atendimento</button>
  </form>;
}
