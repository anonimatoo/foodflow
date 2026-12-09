"use client";

import { useActionState, useState } from "react";
import { formatPrice } from "@/lib/money";
import { importCatalog } from "./catalog-csv-actions";

export function CatalogCsvForm({ slug }: { slug: string }) {
  const [selected, setSelected] = useState<File | null>(null);
  const [state, action, pending] = useActionState(importCatalog.bind(null, slug), {});
  return <form className="form" action={(data) => { if (selected) data.set("csv", selected); action(data); }}>
    <label>Arquivo CSV<input name="csv" type="file" accept=".csv,text/csv" onChange={(event) => setSelected(event.currentTarget.files?.[0] ?? null)} /></label>
    <p>A importação cria novos rascunhos para revisão.</p>
    {state.error && <p className="error" role="alert">{state.error}</p>}
    {state.message && <p role="status">{state.message}</p>}
    {state.preview && <ul className="product-list">{state.preview.map((row, index) =>
      <li key={index}>{row.name}<strong>{formatPrice(row.priceCents)}</strong></li>,
    )}</ul>}
    <div className="actions">
      <button className="button secondary" name="intent" value="preview" disabled={pending}>Validar CSV</button>
      {state.preview && <button className="button" name="intent" value="import" disabled={pending}>Importar rascunhos</button>}
    </div>
  </form>;
}
