"use client";

import { useActionState } from "react";
import { changeMenuImage } from "../../../media-actions";

export function MediaForm({ slug, id }: { slug: string; id?: string }) {
  const [state, action, pending] = useActionState(changeMenuImage.bind(null, slug), {});
  return <form action={action} className="form">
    {id ? <input type="hidden" name="id" value={id} />
      : <label>Imagem JPEG, PNG ou WebP<input type="file" name="image" accept="image/png,image/jpeg,image/webp" required /></label>}
    {state.message && <p role="status">{state.message}</p>}
    {state.error && <p role="alert" className="error">{state.error}</p>}
    <button className="button secondary" disabled={pending}>{id ? "Excluir imagem" : "Enviar imagem"}</button>
  </form>;
}
