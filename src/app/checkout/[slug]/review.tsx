"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import type { selectedOptions } from "@/lib/product-options";
import type { z } from "zod";
import { formatPrice } from "@/lib/money";
import { RecoverCart } from "./recover";
import { useCart } from "../../cart";
import { reviewCart, submitCheckout } from "../actions";

type Modality = "pickup" | "delivery";

type Props = {
  slug: string;
  pix: boolean;
  card: boolean;
  deliveryFee: number | null;
  minimum: number;
  preparationMinutes: number | null;
  requestId: string;
  recovery?: boolean;
  origin?: string;
  consumer?: { id: string; email: string; name: string; phone: string | null };
  addresses: { id: string; label: string; text: string }[];
};

export function Review(props: Props) {
  const { items, change, setNotes, replaceItems } = useCart(props.slug);
  const itemKey = JSON.stringify(items);
  const [modality, setModality] = useState<Modality>("pickup");
  return <>
    <p><Link href={`/cardapio/${props.slug}/conta`}>{props.consumer ? "Minha conta de cliente" : "Entrar ou criar conta"}</Link>
      {props.consumer ? " · Seus pedidos ficarão no histórico." : " · Você também pode continuar como visitante."}</p>
    {items.length > 0 && <div className="form">{items.map((item, index) => <div key={item.productId}>
      <div className="actions">
        <span>Item {index + 1} · {item.quantity} {item.quantity === 1 ? "unidade" : "unidades"}</span>
        <button className="button secondary" type="button" onClick={() => change(item.productId, -1)} aria-label={`Remover unidade do item ${index + 1}`}>−</button>
      </div>
      <label>Observação do item {index + 1}<textarea maxLength={200} defaultValue={item.notes} onBlur={(event) => {
        if (event.currentTarget.value !== (item.notes ?? "")) setNotes(item.productId, event.currentTarget.value);
      }} /></label>
    </div>)}</div>}
    <Quote key={itemKey} {...props} items={items} modality={modality} setModality={setModality} />
    {props.recovery && <RecoverCart slug={props.slug} origin={props.origin} items={items} replaceItems={replaceItems} />}
  </>;
}

function Quote(props: Props & {
  items: { productId: string; quantity: number; notes?: string; options?: z.output<typeof selectedOptions> }[];
  modality: Modality; setModality: (value: Modality) => void;
}) {
  const { slug, items, pix, card, deliveryFee, minimum, preparationMinutes, requestId } = props;
  const enabled = pix || card;
  const { modality, setModality } = props;
  const [quote, refresh, pending] = useActionState(async (_: unknown, form: FormData) => {
    try {
      return await reviewCart(slug, items, String(form.get("coupon") ?? ""));
    } catch {
      return { error: "Não foi possível consultar o cardápio agora. Tente novamente." } as const;
    }
  }, null);
  const applied = quote && "coupon" in quote ? quote.coupon : null;
  const couponDiscount = applied?.discountCents ?? 0;
  const fee = modality === "delivery" ? (deliveryFee ?? 0) : 0;
  return <>
    {items.length ? <form action={refresh} className="form">
      <label>Cupom <input name="coupon" maxLength={28} autoComplete="off" placeholder="Opcional" /></label>
      <button className="button" disabled={pending}>{pending ? "Consultando…" : "Conferir itens e preços"}</button>
    </form> : <p>Seu carrinho está vazio.</p>}
    {quote?.error && <p role="alert" className="error">{quote.error}</p>}
    {quote && "lines" in quote && quote.lines && <div role="status">
      <ul className="product-list">{quote.lines.map((line) => <li key={line.id}>
        <div className="quote-item">
          {line.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img alt="" src={line.imageUrl} referrerPolicy="no-referrer" />
          )}
          <div>
            <p>{line.quantity} × {line.name} · {formatPrice(line.price)} por unidade</p>
            <small>{line.description}</small>
            {line.options.length > 0 && <p><small>{line.options.map(({ group, label }) => `${group}: ${label}`).join(" · ")}</small></p>}
            {line.comboItems.length > 0 && <p><small>Inclui: {line.comboItems.join(", ")}</small></p>}{line.notes && <p><small>Observação: {line.notes}</small></p>}
          </div>
        </div>
        <strong>{formatPrice(line.subtotal)}</strong>
      </li>)}</ul>
      <p className="quote-total">Subtotal <strong>{formatPrice(quote.subtotal + quote.discount)}</strong></p>
      <p className="quote-total">Descontos <strong>{formatPrice(quote.discount)}</strong></p>
      {applied && <p className="quote-total">Cupom {applied.code}<strong>−{formatPrice(couponDiscount)}</strong></p>}
      {"couponRejected" in quote && quote.couponRejected && <p>O cupom informado não foi aplicado.</p>}
      {deliveryFee !== null && <label>Receber pedido<select value={modality} onChange={(event) =>
        setModality(event.target.value === "delivery" ? "delivery" : "pickup")}>
        <option value="pickup">Retirar no restaurante</option><option value="delivery">Receber por entrega</option>
      </select></label>}
      <p className="quote-total">Entrega <strong>{formatPrice(fee)}</strong></p>
      <p className="quote-total"><span>Total</span><output aria-label="Total do pedido"><strong>{formatPrice(quote.subtotal + fee - couponDiscount)}</strong></output></p>
      {preparationMinutes && <p>Preparo estimado: {preparationMinutes} min</p>}
      {quote.subtotal < minimum && <p>Pedido mínimo de {formatPrice(minimum)}.</p>}
      {enabled && quote.subtotal >= minimum && <GuestForm
        slug={slug} items={items} requestId={requestId} subtotal={quote.subtotal} total={quote.subtotal + fee - couponDiscount} coupon={applied?.code ?? ""}
        modality={modality} pix={pix} card={card} consumer={props.consumer} addresses={props.addresses}
      />}
    </div>}
    {!enabled && <p>Pedidos e pagamentos online ainda estão indisponíveis neste checkout.</p>}
    <Link href={`/cardapio/${slug}`}>Voltar ao cardápio</Link>
  </>;
}

function GuestForm({ slug, items, requestId, subtotal, total, coupon, modality, pix, card, consumer, addresses }: {
  slug: string; items: unknown; requestId: string; subtotal: number; total: number; coupon: string;
  modality: Modality; pix: boolean; card: boolean; consumer: Props["consumer"]; addresses: Props["addresses"];
}) {
  const [state, action, pending] = useActionState(submitCheckout.bind(null, slug, items, requestId, subtotal, total, consumer?.id ?? null), {});
  const [address, setAddress] = useState("");
  return <form className="form" action={action}>
    <h2>Dados para o pedido de teste</h2>
    <input type="hidden" name="coupon" value={coupon} />
    <label>Nome<input name="customerName" defaultValue={consumer?.name} autoComplete="name" required maxLength={120} /></label>
    <label>E-mail<input name="email" type="email" autoComplete="email" defaultValue={consumer?.email} readOnly={Boolean(consumer)} required maxLength={254} /></label>
    <label>Telefone<input name="phone" type="tel" autoComplete="tel" defaultValue={consumer?.phone ?? undefined} required maxLength={24} /></label>
    <input type="hidden" name="modality" value={modality} />
    {modality === "delivery" && <>
      {addresses.length > 0 && <label>Usar endereço salvo<select defaultValue="" onChange={(event) =>
        setAddress(addresses.find((entry) => entry.id === event.target.value)?.text ?? "")}>
        <option value="">Digitar endereço</option>{addresses.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
      </select></label>}
      <label>Endereço completo<textarea name="address" autoComplete="street-address" minLength={12} maxLength={250}
        value={address} onChange={(event) => setAddress(event.target.value)} required /></label>
    </>}
    {modality === "pickup" && <input type="hidden" name="address" value="" />}
    <label>Forma de pagamento<select name="paymentMethod">
      {pix && <option value="pix">Pix de teste</option>}
      {card && <option value="card">Cartão de teste</option>}
    </select></label>
    <label className="check-label"><input type="checkbox" name="terms" required />
      <span>Li os <Link href="/termos" target="_blank">termos do teste</Link> e a <Link href="/privacidade" target="_blank">política de privacidade</Link>.</span>
    </label>
    <label className="check-label"><input name="whatsappReminder" type="checkbox" />
      Aceito receber pelo WhatsApp um lembrete sobre o pagamento deste pedido de teste.
    </label>
    {state.error && <p className="error" role="alert">{state.error}</p>}
    <button className="button" disabled={pending}>{pending ? "Registrando…" : "Continuar para pagamento de teste"}</button>
  </form>;
}
