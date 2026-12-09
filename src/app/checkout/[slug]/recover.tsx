"use client";

import { useState, useTransition } from "react";
import { decodeRecoveryCart, encodeRecoveryCart } from "../actions";
import type { useCart } from "../../cart";

type Cart = ReturnType<typeof useCart>;

export function RecoverCart({ slug, origin, items, replaceItems }: {
  slug: string; origin?: string; items: Cart["items"]; replaceItems: Cart["replaceItems"];
}) {
  const [link, setLink] = useState("");
  const [message, setMessage] = useState("");
  const [pending, transition] = useTransition();
  return <details className="form">
    <summary>Guardar ou recuperar carrinho</summary>
    <p>O link vale por 24 horas. Ele inclui itens e opções. Os preços são recalculados no checkout.</p>
    <div className="actions">
      {items.length > 0 && <button type="button" className="button secondary" disabled={pending} onClick={() => transition(async () => {
        try {
          const result = await encodeRecoveryCart(slug, items);
          if (!result.token) { setMessage(result.error ?? "Link indisponível."); return; }
          const url = new URL(`/checkout/${slug}`, origin ?? location.origin);
          url.hash = new URLSearchParams({ recuperar: result.token }).toString();
          setLink(url.href);
          setMessage("Link gerado. Copie-o para usar depois.");
        } catch { setMessage("Não foi possível gerar o link agora."); }
      })}>Gerar link do carrinho</button>}
      <button type="button" className="button secondary" disabled={pending} onClick={() => transition(async () => {
        const token = new URLSearchParams(location.hash.slice(1)).get("recuperar");
        if (!token) { setMessage("Abra primeiro o link que foi salvo."); return; }
        try {
          const result = await decodeRecoveryCart(slug, token);
          if (!result.items) { setMessage(result.error ?? "Carrinho indisponível."); return; }
          if (items.length && !window.confirm("Substituir os itens do carrinho atual pelos itens salvos?")) return;
          replaceItems(result.items);
          history.replaceState(history.state, "", location.pathname + location.search);
          setMessage("Carrinho recuperado. Confira os itens e os preços.");
        } catch { setMessage("Não foi possível recuperar o carrinho agora."); }
      })}>Recuperar carrinho pelo link</button>
    </div>
    {link && <label>Link de recuperação<input readOnly value={link} onFocus={(event) => event.currentTarget.select()} /></label>}
    {message && <p role="status">{message}</p>}
  </details>;
}
