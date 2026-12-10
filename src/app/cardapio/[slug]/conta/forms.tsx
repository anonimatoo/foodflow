"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import type { z } from "zod";
import { consumerAddress } from "@/lib/consumer-validation";
import { useCart } from "@/app/cart";
import { consumerReorder, deleteConsumer, saveConsumerAddress, saveConsumerProfile } from "./actions";

type SavedAddress = Omit<z.output<typeof consumerAddress>, "state"> & { id: string; state: string };

export function ProfileForm({ slug, profile }: { slug: string; profile: { name: string; email: string; phone: string | null; whatsappOptIn: boolean } }) {
  const [state, action, pending] = useActionState(saveConsumerProfile.bind(null, slug), {});
  return <form action={action} className="form">
    <label>Nome<input name="name" defaultValue={profile.name} required maxLength={100} autoComplete="name" /></label>
    <label>E-mail<input readOnly value={profile.email} /></label>
    <label>Telefone<input name="phone" defaultValue={profile.phone ?? ""} maxLength={24} autoComplete="tel" type="tel" /></label>
    <label className="check-label"><input type="checkbox" name="whatsappOptIn" defaultChecked={profile.whatsappOptIn} />
      Quero registrar preferência de contato pelo WhatsApp. Cada pedido pode ter sua própria autorização.</label>
    {state.error && <p role="alert">{state.error}</p>}
    {state.message && <p role="status">{state.message}</p>}
    <button className="button" disabled={pending}>Salvar perfil</button>
  </form>;
}

export function AddressForm({ slug, address }: { slug: string; address?: SavedAddress }) {
  const [state, action, pending] = useActionState(saveConsumerAddress.bind(null, slug, address?.id ?? null), {});
  return <form action={action} className="form">
    <label>Nome do endereço<input name="label" required maxLength={30} defaultValue={address?.label} /></label>
    <div className="consumer-fields">
      <label>CEP<input name="cep" required autoComplete="postal-code" inputMode="numeric" maxLength={9} defaultValue={address?.cep} /></label>
      <label>Rua<input name="street" required autoComplete="address-line1" maxLength={60} defaultValue={address?.street} /></label>
      <label>Número<input name="number" required maxLength={12} defaultValue={address?.number} /></label>
      <label>Complemento<input name="complement" autoComplete="address-line2" maxLength={30} defaultValue={address?.complement} /></label>
      <label>Bairro<input name="neighborhood" required maxLength={35} defaultValue={address?.neighborhood} /></label>
      <label>Cidade<input name="city" required autoComplete="address-level2" maxLength={35} defaultValue={address?.city} /></label>
      <label>Estado<select name="state" required defaultValue={address?.state ?? ""} autoComplete="address-level1">
        <option value="">Selecione</option>{consumerAddress.shape.state.options.map((state) => <option key={state}>{state}</option>)}
      </select></label>
      <label>Referência<input name="reference" maxLength={35} defaultValue={address?.reference} /></label>
    </div>
    {state.error && <p role="alert">{state.error}</p>}
    {state.message && <p role="status">{state.message}</p>}
    <button className="button" disabled={pending}>Salvar endereço</button>
  </form>;
}

export function ReorderButton({ slug, orderId }: { slug: string; orderId: string }) {
  const { items, replaceItems } = useCart(slug);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const router = useRouter();
  return <div><button className="button secondary" type="button" disabled={pending} onClick={async () => {
    if (items.length && !window.confirm("Substituir os itens do carrinho por este pedido?")) return;
    setPending(true);
    setError("");
    try {
      const result = await consumerReorder(slug, orderId);
      if (result.items) {
        replaceItems(result.items);
        router.push(`/checkout/${slug}`);
      } else {
        setError(result.error);
      }
    } catch {
      setError("Não foi possível consultar este pedido agora.");
    } finally {
      setPending(false);
    }
  }}>{pending ? "Conferindo itens…" : "Repetir pedido"}</button>{error && <p role="alert">{error}</p>}</div>;
}

export function DeleteAccount({ slug }: { slug: string }) {
  const [state, action, pending] = useActionState(deleteConsumer.bind(null, slug), {});
  return <details className="panel">
    <summary>Excluir minha conta</summary>
    <p>O perfil, endereços, favoritos e acesso ao histórico serão removidos. Registros de pedidos podem ser mantidos para cumprir obrigações legais.</p>
    <form action={action} className="form">
      <label>Senha atual<input type="password" name="password" autoComplete="current-password" minLength={12} maxLength={128} required /></label>
      <label className="check-label"><input type="checkbox" name="confirmation" required />Confirmo que quero excluir esta conta.</label>
      {state.error && <p role="alert">{state.error}</p>}
      <button className="button secondary" disabled={pending}>Excluir conta definitivamente</button>
    </form>
  </details>;
}
