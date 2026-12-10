"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { changeMenuImage } from "../../../media-actions";

const formats = "image/png,image/jpeg,image/webp";
const maxOutput = 768 * 1024;

async function preparePhoto(file: File) {
  if (!formats.split(",").includes(file.type) || !file.size || file.size > 15 * 1024 * 1024) {
    throw new Error("Escolha uma imagem JPEG, PNG ou WebP de até 15 MB.");
  }

  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("O navegador não conseguiu preparar a imagem.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [.85, .72, .57]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      if (blob?.type === "image/webp" && blob.size <= maxOutput) return new File([blob], "foto.webp", { type: blob.type });
    }
    if (file.size <= maxOutput && bitmap.width * bitmap.height <= 12_000_000 &&
        bitmap.width <= 6000 && bitmap.height <= 6000) return file;
    throw new Error("A imagem ficou acima do limite. Escolha uma foto menor.");
  } finally {
    bitmap.close();
  }
}

function PhotoUpload() {
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const selection = useRef(0);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState(false);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  async function select(file?: File) {
    const current = ++selection.current;
    if (input.current) input.current.value = "";
    setUrl("");
    setError("");
    setProcessing(Boolean(file));
    if (!file) return;
    try {
      const prepared = await preparePhoto(file);
      if (!input.current || selection.current !== current) return;
      const transfer = new DataTransfer();
      transfer.items.add(prepared);
      input.current.files = transfer.files;
      setUrl(URL.createObjectURL(prepared));
    } catch (error) {
      if (selection.current === current) setError(error instanceof Error && error.message.startsWith("Escolha")
        ? error.message : "Não foi possível preparar a foto. Selecione outro arquivo JPEG, PNG ou WebP.");
    } finally {
      if (selection.current === current) setProcessing(false);
    }
  }

  return <fieldset className="photo-upload" disabled={processing}>
    <legend>Foto do cardápio</legend>
    <div className="photo-drop" onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
      event.preventDefault();
      void select(event.dataTransfer.files[0]);
    }}>
      <label>Escolher imagem<input ref={input} type="file" name="image" accept={formats} required
        onChange={(event) => void select(event.currentTarget.files?.[0])} /></label>
      <p>Você também pode arrastar a foto até aqui.</p>
      <input ref={camera} type="file" accept="image/jpeg" capture="environment" hidden
        onChange={(event) => {
          void select(event.currentTarget.files?.[0]);
          event.currentTarget.value = "";
        }} />
      <button type="button" className="button secondary" onClick={() => camera.current?.click()}>Usar câmera</button>
    </div>
    {processing && <p role="status">Preparando foto…</p>}
    {error && <p role="alert" className="error">{error}</p>}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {url && <img className="photo-preview" src={url} alt="Prévia da imagem selecionada" />}
  </fieldset>;
}

export function MediaForm({ slug, id }: { slug: string; id?: string }) {
  const [uploadVersion, setUploadVersion] = useState(0);
  const [state, action, pending] = useActionState(async (previous: Parameters<typeof changeMenuImage>[1], form: FormData) => {
    const result = await changeMenuImage(slug, previous, form);
    if (result.message && !id) setUploadVersion((current) => current + 1);
    return result;
  }, {});
  return <form action={action} className="form" onSubmit={(event) => {
    if (id && !window.confirm("Excluir esta imagem da galeria?")) event.preventDefault();
    if (!id) {
      const input = event.currentTarget.elements.namedItem("image");
      if (!(input instanceof HTMLInputElement) || !input.files?.length) event.preventDefault();
    }
  }}>
    {id ? <input type="hidden" name="id" value={id} /> : <PhotoUpload key={uploadVersion} />}
    {state.message && <p role="status">{state.message}</p>}
    {state.error && <p role="alert" className="error">{state.error}</p>}
    <button className="button secondary" disabled={pending}>{pending ? "Aguarde…" : id ? "Excluir imagem" : "Enviar imagem"}</button>
  </form>;
}
