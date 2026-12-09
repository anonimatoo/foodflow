"use client";

import { useActionState } from "react";
import { managePayment } from "./actions";

export function PaymentActions({ slug, id, status }: { slug: string; id: string; status: string }) {
  const [state, action, pending] = useActionState(managePayment.bind(null, slug), {});
  return <form action={action} className="form">
    <input type="hidden" name="id" value={id} />
    {state.message && <p role="status">{state.message}</p>}
    <div className="actions">
      <button className="button secondary" name="operation" value="refresh" disabled={pending}>Consultar provedor</button>
      {["awaiting_payment", "processing"].includes(status) && <button className="button secondary" name="operation" value="cancel" disabled={pending}>Cancelar cobrança de teste</button>}
      {status === "approved" && <button className="button secondary" name="operation" value="refund" disabled={pending}
        onClick={(event) => { if (!window.confirm("Solicitar reembolso integral desta cobrança de teste?")) event.preventDefault(); }}>Reembolsar teste</button>}
    </div>
  </form>;
}
