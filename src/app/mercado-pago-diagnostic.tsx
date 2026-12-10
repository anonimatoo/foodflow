"use client";

import { useActionState } from "react";
import { diagnoseMercadoPago } from "./mercado-pago-actions";

export function MercadoPagoDiagnostic({ slug }: { slug: string }) {
  const [state, action, pending] = useActionState(diagnoseMercadoPago.bind(null, slug), {});
  return <form className="form" action={action}>
    {state.message && <p role="status">{state.message}</p>}
    <div className="actions">
      <button className="button secondary" name="operation" value="verify" disabled={pending}>Testar conexão do vendedor</button>
      <button className="button secondary" name="operation" value="rotate" disabled={pending}>Atualizar criptografia da conexão</button>
    </div>
  </form>;
}
