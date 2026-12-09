"use client";

import Link from "next/link";
import { useActionState } from "react";
import { formatPrice } from "@/lib/money";
import { useCart } from "../../cart";
import { reviewCart } from "../actions";

export function Review({ slug }: { slug: string }) {
  const { items } = useCart(slug);
  const itemKey = JSON.stringify(items);
  return <Quote key={itemKey} slug={slug} items={items} />;
}

function Quote({ slug, items }: { slug: string; items: { productId: string; quantity: number }[] }) {
  const [quote, refresh, pending] = useActionState(async () => {
    try {
      return await reviewCart(slug, items);
    } catch {
      return { error: "Não foi possível consultar o cardápio agora. Tente novamente." } as const;
    }
  }, null);
  return <>
    {items.length ? <form action={refresh} className="form">
      <button className="button" disabled={pending}>{pending ? "Consultando…" : "Conferir itens e preços"}</button>
    </form> : <p>Seu carrinho está vazio.</p>}
    {quote?.error && <p role="alert" className="error">{quote.error}</p>}
    {quote && "lines" in quote && quote.lines && <div role="status">
      <ul className="product-list">{quote.lines.map((line) => <li key={line.id}>
        <span>{line.quantity} × {line.name} · {formatPrice(line.price)} por unidade</span>
        <strong>{formatPrice(line.subtotal)}</strong>
      </li>)}</ul>
      <p className="quote-total">Subtotal <strong>{formatPrice(quote.subtotal)}</strong></p>
    </div>}
    <p>Pedidos e pagamentos online ainda estão indisponíveis neste checkout.</p>
    <Link href={`/cardapio/${slug}`}>Voltar ao cardápio</Link>
  </>;
}
