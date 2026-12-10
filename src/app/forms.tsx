"use client";

import type { menuCategories, products } from "@/lib/schema";
import { promotionPickerValue, weekdays } from "@/lib/store-hours";
import { useActionState } from "react";
import { addCategory, login, register, registerTeamAccount, saveBranding, saveQuickProduct, saveService, updateCatalogProduct } from "./actions";

export function AccountForm({ mode = "login" }: { mode?: "login" | "restaurant" | "team" }) {
  const submit = { login, restaurant: register, team: registerTeamAccount }[mode];
  const label = { login: "Entrar", restaurant: "Cadastrar restaurante", team: "Criar conta de equipe" }[mode];
  const signup = mode !== "login";
  const [state, action, pending] = useActionState(submit, {});
  return <form action={action} className="form">
    {mode === "restaurant" && <>
      <label>Nome fantasia<input name="tradeName" required maxLength={100} /></label>
      <label>Razão social<input name="legalName" required maxLength={150} /></label>
      <label>CNPJ<input name="cnpj" required inputMode="numeric" maxLength={20} /></label>
      <label>Endereço do cardápio<input name="slug" required minLength={3} maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="meu-restaurante" /></label>
    </>}
    <label>E-mail<input name="email" type="email" required maxLength={254} autoComplete="email" /></label>
    <label>Senha{signup && <small>Use pelo menos 12 caracteres.</small>}<input name="password" type="password" required minLength={12} maxLength={128} autoComplete={signup ? "new-password" : "current-password"} /></label>
    {state.error && <p className="error" role="alert">{state.error}</p>}
    <button className="button" disabled={pending}>{pending ? "Aguarde…" : label}</button>
  </form>;
}

type Category = typeof menuCategories.$inferSelect;
type Product = typeof products.$inferSelect;

function priceValue(cents?: number | null) {
  return cents == null ? "" : (cents / 100).toFixed(2).replace(".", ",");
}

export function ProductForm({ slug, categories, product }: { slug: string; categories: Category[]; product?: Product }) {
  const [state, action, pending] = useActionState(updateCatalogProduct.bind(null, slug, product?.id ?? null), {});
  return <form action={action} className="form">
    <label>Nome<input name="name" required minLength={2} maxLength={100} defaultValue={product?.name} /></label>
    <label>Descrição<textarea name="description" maxLength={500} rows={3} defaultValue={product?.description} /></label>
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
    <label>Preço em reais<input name="price" inputMode="decimal" placeholder="32,90" required defaultValue={priceValue(product?.priceCents)} /></label>
    <label>URL HTTPS da imagem<input name="imageUrl" type="url" maxLength={1024} defaultValue={product?.imageUrl ?? ""} /></label>
    <label>Categoria<select aria-label="Categoria" name="categoryId" defaultValue={product?.categoryId ?? ""}>
      <option value="">Sem categoria</option>
      {categories.map((cat) => <option key={cat.id} value={cat.id}>{cat.parentId ? `${categories.find((parent) => parent.id === cat.parentId)?.name} / ` : ""}{cat.name}</option>)}
    </select></label>
    <label>Posição no cardápio<input type="number" name="sortOrder" min={0} max={10000} defaultValue={product?.sortOrder ?? 0} /></label>
    <label>Estoque<small>Deixe em branco para disponibilidade sem limite de unidades.</small><input type="number" name="stock" min={0} max={999999} defaultValue={product?.stock ?? ""} /></label>
    <label className="check-label"><input name="isActive" type="checkbox" defaultChecked={product?.isActive ?? true} /> Publicar produto</label>
    <label className="check-label"><input name="featured" type="checkbox" defaultChecked={product?.featured} /> Destacar no cardápio</label>
    <fieldset className="promotion-fields"><legend>Promoção agendada</legend>
      <label>Preço promocional<input name="promotionalPrice" inputMode="decimal" defaultValue={priceValue(product?.promotionalPriceCents)} /></label>
      <label>Início (horário de São Paulo)<input type="datetime-local" step="1" name="promoStartsAt" defaultValue={promotionPickerValue(product?.promoStartsAt)} /></label>
      <label>Fim (horário de São Paulo)<input type="datetime-local" step="1" name="promoEndsAt" defaultValue={promotionPickerValue(product?.promoEndsAt)} /></label>
    </fieldset>
    {state.error && <p className="error" role="alert">{state.error}</p>}
    {state.message && <p role="status">{state.message}</p>}
    <button className="button" disabled={pending}>{pending ? "Salvando…" : product ? "Salvar produto" : "Cadastrar produto"}</button>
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

export function BrandingForm({ slug, settings }: {
  slug: string;
  settings?: { logoUrl: string | null; bannerUrl: string | null; brandColor: string; whatsapp: string | null };
}) {
  const [state, action, pending] = useActionState(saveBranding.bind(null, slug), {});
  return <form action={action} className="form">
    <label>URL HTTPS do logotipo<input name="logoUrl" type="url" defaultValue={settings?.logoUrl ?? ""} maxLength={1024} /></label>
    <label>URL HTTPS do banner<input name="bannerUrl" type="url" defaultValue={settings?.bannerUrl ?? ""} maxLength={1024} /></label>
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
