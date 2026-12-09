"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { formatPrice } from "@/lib/money";
import { cartInput } from "@/lib/validation";

const empty = "[]";
const changed = "foodflow-cart";
const fallback = new Map<string, string>();

function readCart(key: string) {
  try {
    return sessionStorage.getItem(key) ?? empty;
  } catch {
    return fallback.get(key) ?? empty;
  }
}

function subscribe(listener: () => void) {
  window.addEventListener(changed, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(changed, listener);
    window.removeEventListener("storage", listener);
  };
}

export function useCart(slug: string) {
  const key = `foodflow-cart:${slug}`;
  const snapshot = useSyncExternalStore(subscribe, () => readCart(key), () => empty);
  let stored: unknown;
  try {
    stored = JSON.parse(snapshot);
  } catch {
    stored = [];
  }
  const parsed = cartInput.safeParse(stored);
  const items = parsed.success ? parsed.data : [];

  function change(productId: string, step: number) {
    const existing = items.find((item) => item.productId === productId);
    const quantity = (existing?.quantity ?? 0) + step;
    if (quantity > 20 || quantity < 0 || (!existing && items.length === 40)) return;
    const next = items.filter((item) => item.productId !== productId);
    if (quantity) next.push({ productId, quantity });
    const value = JSON.stringify(next);
    try {
      sessionStorage.setItem(key, value);
    } catch {
      fallback.set(key, value);
    }
    window.dispatchEvent(new Event(changed));
  }

  return { items, change };
}

type Product = { id: string; name: string; description: string; priceCents: number; imageUrl: string | null };

export function MenuCart({ slug, products }: { slug: string; products: Product[] }) {
  const { items, change } = useCart(slug);
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  return <>
    <ul className="menu-grid">{products.map((product) => {
      const quantity = items.find((item) => item.productId === product.id)?.quantity ?? 0;
      return <li className="panel menu-item" key={product.id}>
        {product.imageUrl && (
          // The browser loads restaurant-provided photos directly.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
        )}
        <div>
          <h2>{product.name}</h2><p>{product.description}</p>
          <div className="heading">
            <strong>{formatPrice(product.priceCents)}</strong>
            <div className="quantity">
              {quantity > 0 && <>
                <button type="button" className="button secondary" onClick={() => change(product.id, -1)} aria-label={`Remover uma unidade de ${product.name}`}><Minus size={16} aria-hidden /></button>
                <span aria-live="polite">{quantity}</span>
              </>}
              <button type="button" className="button secondary" onClick={() => change(product.id, 1)} disabled={quantity >= 20 || (!quantity && items.length >= 40)} aria-label={`Adicionar uma unidade de ${product.name}`}><Plus size={16} aria-hidden /></button>
            </div>
          </div>
        </div>
      </li>;
    })}</ul>
    {count > 0 && <div className="cart-bar">
      <Link className="button" href={`/checkout/${slug}`}><ShoppingBag size={18} aria-hidden /> Ver carrinho · {count} {count === 1 ? "item" : "itens"}</Link>
    </div>}
  </>;
}
