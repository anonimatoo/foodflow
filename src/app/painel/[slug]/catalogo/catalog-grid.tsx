"use client";

import Link from "next/link";
import { useState } from "react";
import { PackageOpen } from "lucide-react";
import { formatPrice } from "@/lib/money";

type Card = {
  id: string; name: string; image: string | null; price: number; category: string;
  active: boolean; featured: boolean; stock: number | null; promo: boolean;
};
const pageSize = 12;

export function CatalogGrid({ base, products }: { base: string; products: Card[] }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [availability, setAvailability] = useState("");
  const [stock, setStock] = useState("");
  const [sort, setSort] = useState("");
  const [page, setPage] = useState(1);
  const categories = [...new Set(products.map((item) => item.category))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const term = search.trim().toLocaleLowerCase("pt-BR");
  const results = products.filter((item) => item.name.toLocaleLowerCase("pt-BR").includes(term) &&
    (!category || item.category === category) && (!availability || item.active === (availability === "active")) &&
    (!stock || (stock === "sold-out" ? item.stock === 0 : item.stock === null || item.stock > 0)));
  if (sort === "price") results.sort((a, b) => a.price - b.price);
  if (sort === "name") results.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const totalPages = Math.max(1, Math.ceil(results.length / pageSize));
  const current = Math.min(page, totalPages);
  return <>
    <div className="panel catalog-filters">
      <label>Buscar produto<input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
      <label>Categoria<select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>
        <option value="">Todas</option>{categories.map((value) => <option key={value}>{value}</option>)}
      </select></label>
      <label>Publicação<select value={availability} onChange={(event) => { setAvailability(event.target.value); setPage(1); }}>
        <option value="">Todas</option><option value="active">Publicados</option><option value="draft">Rascunhos</option>
      </select></label>
      <label>Estoque<select value={stock} onChange={(event) => { setStock(event.target.value); setPage(1); }}>
        <option value="">Todos</option><option value="in-stock">Disponível</option><option value="sold-out">Esgotado</option>
      </select></label>
      <label>Ordenar<select value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}>
        <option value="">Ordem do cardápio</option><option value="name">Nome</option><option value="price">Menor preço</option>
      </select></label>
    </div>
    <p aria-live="polite">{results.length} {results.length === 1 ? "produto" : "produtos"}</p>
    {results.length ? <ul className="catalog-cards">{results.slice((current - 1) * pageSize, current * pageSize).map((item) =>
      <li className="panel catalog-card" key={item.id}>
        <div className="catalog-photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {item.image ? <img src={item.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <PackageOpen aria-hidden />}
        </div>
        <div className="catalog-card-body"><small>{item.category}</small><h2>{item.name}</h2><strong>{formatPrice(item.price)}</strong>
          <p>{item.active ? "Publicado" : "Rascunho"}{item.featured ? " · Destaque" : ""}{item.promo ? " · Promoção" : ""}</p>
          <p>{item.stock === null ? "Estoque sem limite" : `Estoque: ${item.stock}`}</p>
          <Link href={base + "/" + item.id}>Editar {item.name}</Link>
        </div>
      </li>)}</ul> : <div className="panel empty"><PackageOpen aria-hidden /><p>Nenhum produto corresponde aos filtros.</p></div>}
    {totalPages > 1 && <nav className="actions" aria-label="Paginação do catálogo">
      <button className="button secondary" disabled={current === 1} onClick={() => setPage(current - 1)}>Anterior</button>
      <span>Página {current} de {totalPages}</span><button className="button secondary" disabled={current === totalPages} onClick={() => setPage(current + 1)}>Próxima</button>
    </nav>}
  </>;
}
