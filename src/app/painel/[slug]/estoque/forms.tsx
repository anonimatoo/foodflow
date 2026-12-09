"use client";

import { useActionState, useState } from "react";
import { saveStock } from "./actions";

type Option = { id: string; name: string };
type Props = { slug: string } & (
  { operation: "create" } |
  { operation: "move"; requestId: string; ingredients: Option[] } |
  { operation: "recipe"; ingredients: Option[]; products: Option[] }
);

export function StockForm(props: Props) {
  const [result, action, pending] = useActionState(saveStock.bind(null, props.slug), {});
  const [kind, setKind] = useState("purchase");
  return <form action={action} className="form">
    <input type="hidden" name="operation" value={props.operation} />
    {props.operation === "create" ? <>
      <label>Nome do ingrediente<input name="name" required maxLength={80} /></label>
      <label>Unidade<select name="unit"><option value="g">Grama</option><option value="ml">Mililitro</option><option value="un">Unidade</option></select></label>
      <label>Estoque mínimo na unidade escolhida<input name="minimum" required inputMode="decimal" defaultValue="0" maxLength={10} /></label>
    </> : <>
      {"products" in props && <>
        <label>Produto<select name="productId" required>{props.products.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
        <label>Rendimento em porções<input name="portions" type="number" required min={1} max={10000} /></label>
      </>}
      <label>Ingrediente<select name="ingredientId" required>{props.ingredients.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
      {props.operation === "move" && <>
        <input type="hidden" name="requestId" value={props.requestId} />
        <label>Movimento<select name="kind" value={kind} onChange={(event) => setKind(event.target.value)}>
          <option value="purchase">Compra</option><option value="consumption">Consumo</option><option value="waste">Desperdício</option>
        </select></label>
        {kind === "purchase" && <label>Custo total da compra em reais<input name="cost" inputMode="decimal" required maxLength={8} /></label>}
      </>}
      <label>Quantidade<input name="quantity" inputMode="decimal" required maxLength={10} /></label>
      {props.operation === "recipe" && <p>Use a unidade do ingrediente. Para remover o ingrediente da ficha, informe quantidade zero.</p>}
    </>}
    <button className="button" disabled={pending}>
      {({ create: "Cadastrar ingrediente", move: "Registrar movimento", recipe: "Salvar ficha técnica" })[props.operation]}
    </button>
    {result.message && <p role="status">{result.message}</p>}
    {result.error && <p className="error" role="alert">{result.error}</p>}
  </form>;
}
