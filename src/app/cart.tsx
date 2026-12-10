"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { resolveOptions, type OptionGroup } from "@/lib/product-options";
import { formatPrice } from "@/lib/money";
import { cartInput } from "@/lib/validation";

const empty = "[]";
const changed = "foodflow-cart";
const fallback = new Map<string, string>();

function readCart(key: string) {
  try {
    return fallback.get(key) ?? localStorage.getItem(key) ?? sessionStorage.getItem(key) ?? empty;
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

  function write(next: typeof items) {
    const value = JSON.stringify(next);
    try {
      localStorage.setItem(key, value);
      fallback.delete(key);
    } catch {
      fallback.set(key, value);
    }
    window.dispatchEvent(new Event(changed));
  }

  function change(productId: string, step: number, options?: { group: string; label: string }[]) {
    const existing = items.find((item) => item.productId === productId);
    const quantity = (existing?.quantity ?? 0) + step;
    if (quantity > 20 || quantity < 0 || (!existing && items.length === 40)) return;
    const next = items.filter((item) => item.productId !== productId);
    if (quantity) next.push({ ...existing, productId, quantity, options: options ?? existing?.options });
    write(next);
  }

  function setNotes(productId: string, notes: string) {
    write(items.map((item) => item.productId === productId ? { ...item, notes } : item));
  }

  return { items, change, setNotes, replaceItems: write };
}

type Product = {
  id: string; name: string; description: string; priceCents: number; listPriceCents: number;
  imageUrl: string | null; photoUrls?: string[]; ingredients: string; stock: number | null;
  featured: boolean; categoryId: string | null; optionGroups: OptionGroup[]; comboItems: string[];
};
type Category = { id: string; name: string; parentId: string | null };

function searchText(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR").trim();
}

export function MenuCart({ slug, products, categories = [], bestSellers = [], preview = false, showHighlights = true }: { slug: string; products: Product[]; categories?: Category[]; bestSellers?: string[]; preview?: boolean; showHighlights?: boolean }) {
  const { items, change } = useCart(slug);
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const words = searchText(search).split(/\s+/).filter(Boolean);
  const visible = products.filter((item) =>
    (!category || item.categoryId === category || categories.some((child) => child.id === item.categoryId && child.parentId === category)) &&
    words.every((word) => searchText(`${item.name} ${item.description} ${item.ingredients}`).includes(word)),
  );
  return <>
    <div className="catalog-filters">
      <label>Buscar no cardápio<input type="search" value={search} maxLength={100} onChange={(event) => setSearch(event.target.value)} /></label>
      {categories.length > 0 && <label>Filtrar por categoria<select value={category} onChange={(event) => setCategory(event.target.value)}>
        <option value="">Todas as categorias</option>
        {categories.map((item) => <option value={item.id} key={item.id}>{item.parentId ? `${categories.find((parent) => parent.id === item.parentId)?.name} / ` : ""}{item.name}</option>)}
      </select></label>}
    </div>
    {categories.length > 0 && <nav aria-label="Categorias do cardápio" className="category-strip">
      <button type="button" aria-pressed={!category} onClick={() => setCategory("")}>Todas</button>
      {categories.filter((item) => !item.parentId).map((item) => <button type="button" key={item.id}
        aria-pressed={category === item.id} onClick={() => setCategory(item.id)}>{item.name}</button>)}
    </nav>}
    {visible.length === 0 && <p role="status">Nenhum produto encontrado.</p>}
    <ul className="menu-grid">{visible.map((product) => {
      const existing = items.find((item) => item.productId === product.id);
      const quantity = existing?.quantity ?? 0;
      const unavailable = quantity >= (product.stock ?? 20) || quantity >= 20 || (!quantity && items.length >= 40);
      return <li className="panel menu-item" key={product.id}>
        <ProductGallery key={product.id} product={product} />
        <div>
          {showHighlights && product.featured && <p className="menu-tag">Em destaque</p>}
          {showHighlights && bestSellers.includes(product.id) && <p className="menu-tag">Entre os mais pedidos</p>}
          <h2>{product.name}</h2><p>{product.description}</p>
          {product.ingredients && <p><small>Ingredientes: {product.ingredients}</small></p>}
          {product.comboItems.length > 0 && <p><small>Inclui: {product.comboItems.join(", ")}</small></p>}
          <div className="heading">
            <div>{product.listPriceCents > product.priceCents && <del>{formatPrice(product.listPriceCents)}</del>} <strong>{formatPrice(product.priceCents)}</strong></div>
            {(product.stock === 0 || (product.stock !== null && quantity >= product.stock)) && <p>Estoque insuficiente para adicionar.</p>}
            {!preview && <div className="quantity">
              {quantity > 0 && <>
                <button type="button" className="button secondary" onClick={() => change(product.id, -1)} aria-label={`Remover uma unidade de ${product.name}`}><Minus size={16} aria-hidden /></button>
                <span aria-live="polite">{quantity}</span>
              </>}
              {!product.optionGroups.length && <button type="button" className="button secondary" onClick={() => change(product.id, 1)} disabled={unavailable} aria-label={`Adicionar uma unidade de ${product.name}`}><Plus size={16} aria-hidden /></button>}
            </div>}
          </div>
          {!preview && product.optionGroups.length > 0 && <OptionsForm product={product} unavailable={unavailable}
            selections={existing?.options} add={(options) => change(product.id, 1, options)} />}
          {preview && product.optionGroups.length > 0 && <p><small>Opções: {product.optionGroups.map((group) => group.name).join(", ")}</small></p>}
        </div>
      </li>;
    })}</ul>
    {!preview && count > 0 && <div className="cart-bar">
      <Link className="button" href={`/checkout/${slug}`}><ShoppingBag size={18} aria-hidden /> Ver carrinho · {count} {count === 1 ? "item" : "itens"}</Link>
    </div>}
  </>;
}

function ProductGallery({ product }: { product: Product }) {
  const photos = product.photoUrls?.length ? product.photoUrls : product.imageUrl ? [product.imageUrl] : [];
  const [position, setPosition] = useState(0);
  if (!photos.length) return null;
  const index = Math.min(position, photos.length - 1);
  return <figure className="menu-product-gallery">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={photos[index]} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
    {photos.length > 1 && <figcaption aria-label={`Fotos de ${product.name}`}>
      <button className="button secondary" type="button" disabled={index === 0} onClick={() => setPosition(index - 1)} aria-label={`Foto anterior de ${product.name}`}>‹</button>
      <span aria-live="polite">{index + 1} / {photos.length}</span>
      <button className="button secondary" type="button" disabled={index === photos.length - 1} onClick={() => setPosition(index + 1)} aria-label={`Próxima foto de ${product.name}`}>›</button>
    </figcaption>}
  </figure>;
}

function OptionsForm({ product, unavailable, selections, add }: {
  product: Product; unavailable: boolean; selections?: { group: string; label: string }[];
  add: (options: { group: string; label: string }[]) => void;
}) {
  return <form className="form" onSubmit={(event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const options = product.optionGroups.flatMap((group, index) => data.getAll(`option-${index}`)
      .map((label) => ({ group: group.name, label: String(label) })));
    if (resolveOptions(product.optionGroups, options)) add(options);
  }}>
    {product.optionGroups.map((group, index) => <fieldset className="promotion-fields" key={group.name}>
      <legend>{group.name}</legend>
      {group.choices.map((choice) => <label className="check-label" key={choice.label}>
        <input type={group.kind === "choice" ? "radio" : "checkbox"} name={`option-${index}`} value={choice.label}
          required={group.kind === "choice"} defaultChecked={selections?.some(({ group: name, label }) => name === group.name && label === choice.label)} />
        {choice.label}{choice.surchargeCents > 0 && ` · +${formatPrice(choice.surchargeCents)}`}
      </label>)}
    </fieldset>)}
    <button className="button secondary" disabled={unavailable}>Adicionar {product.name}</button>
    {selections && <small>A seleção vale para todas as unidades deste produto no carrinho.</small>}
  </form>;
}
