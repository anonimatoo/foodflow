"use client";

import { useActionState } from "react";
import { savePrintDevice } from "./actions";

type Props = { slug: string } & (
  { operation: "pair" } |
  { operation: "revoke"; deviceId: string } |
  { operation: "reprint"; deviceId: string; orderId: string; requestKey: string }
);

export function PrintDeviceForm(props: Props) {
  const [state, action, pending] = useActionState(savePrintDevice.bind(null, props.slug), {});
  return <form className="form" action={action}>
    <input type="hidden" name="operation" value={props.operation} />
    {"deviceId" in props && <input type="hidden" name="deviceId" value={props.deviceId} />}
    {props.operation === "reprint" && <>
      <input type="hidden" name="orderId" value={props.orderId} />
      <input type="hidden" name="requestKey" value={props.requestKey} />
    </>}
    {props.operation === "pair" && <>
      <label>Nome da impressora<input name="name" required maxLength={60} /></label>
      <label>Setor<input name="sector" required maxLength={50} /></label>
      <label>Largura<select name="width"><option value="58">58 mm</option><option value="80">80 mm</option></select></label>
      <label className="check-label"><input name="automatic" type="checkbox" /> Encaminhar automaticamente cada novo pedido aprovado</label>
    </>}
    <button className="button secondary" disabled={pending}>
      {({ pair: "Registrar impressora", revoke: "Revogar acesso", reprint: "Reimprimir" })[props.operation]}
    </button>
    {state.error && <p role="alert">{state.error}</p>}
    {state.message && <p role="status">{state.message}</p>}
    {state.token && <label>Chave do agente. Copie agora e guarde no computador da impressora.
      <input readOnly value={state.token} autoComplete="off" />
    </label>}
  </form>;
}
