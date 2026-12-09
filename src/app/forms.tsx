"use client";

import { useActionState } from "react";
import { addProduct, login, register, saveBranding } from "./actions";

export function AccountForm({ signup = false }: { signup?: boolean }) {
  const [state, action, pending] = useActionState(signup ? register : login, {});
  return <form action={action} className="form">
    {signup && <>
      <label>Nome fantasia<input name="tradeName" required maxLength={100} /></label>
      <label>Razão social<input name="legalName" required maxLength={150} /></label>
      <label>CNPJ<input name="cnpj" required inputMode="numeric" maxLength={20} /></label>
      <label>Endereço do cardápio<input name="slug" required minLength={3} maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="meu-restaurante" /></label>
    </>}
    <label>E-mail<input name="email" type="email" required maxLength={254} autoComplete="email" /></label>
    <label>Senha{signup && <small>Use pelo menos 12 caracteres.</small>}<input name="password" type="password" required minLength={12} maxLength={128} autoComplete={signup ? "new-password" : "current-password"} /></label>
    {state.error && <p className="error" role="alert">{state.error}</p>}
    <button className="button" disabled={pending}>{pending ? "Aguarde…" : signup ? "Cadastrar restaurante" : "Entrar"}</button>
  </form>;
}

export function ProductForm({ slug }: { slug: string }) {
  const [state, action, pending] = useActionState(addProduct.bind(null, slug), {});
  return <form action={action} className="form">
    <label>Nome<input name="name" required minLength={2} maxLength={100} /></label>
    <label>Descrição<textarea name="description" maxLength={500} rows={3} /></label>
    <label>Preço em reais<input name="price" inputMode="decimal" placeholder="32,90" required /></label>
    <label>URL HTTPS da imagem<input name="imageUrl" type="url" maxLength={1024} /></label>
    {state.error && <p className="error" role="alert">{state.error}</p>}
    {state.message && <p role="status">{state.message}</p>}
    <button className="button" disabled={pending}>{pending ? "Salvando…" : "Cadastrar produto"}</button>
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
