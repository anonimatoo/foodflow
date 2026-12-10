"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { changeMenuImage, type UploadedPhoto } from "../../../media-actions";

const formats = "image/png,image/jpeg,image/webp";
const maxOutput = 768 * 1024;
const batchLimit = 6;

type Photo = { file: File; url: string; square: boolean; x: number; y: number; zoom: number };

async function preparePhoto(photo: Photo) {
  const bitmap = await createImageBitmap(photo.file);
  try {
    const edge = Math.min(bitmap.width, bitmap.height) / photo.zoom;
    const width = photo.square ? edge : bitmap.width;
    const height = photo.square ? edge : bitmap.height;
    const scale = Math.min(1, 1600 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("O navegador não conseguiu preparar a imagem.");
    context.drawImage(bitmap, (bitmap.width - width) * (photo.square ? photo.x / 100 : 0),
      (bitmap.height - height) * (photo.square ? photo.y / 100 : 0), width, height, 0, 0, canvas.width, canvas.height);
    for (const quality of [.85, .72, .57, .42]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      if (blob?.type === "image/webp" && blob.size <= maxOutput) return new File([blob], "foto.webp", { type: blob.type });
    }
    throw new Error("A imagem ficou acima do limite após a compressão.");
  } finally { bitmap.close(); }
}

export function PhotoUpload({ slug, unavailable, limit = batchLimit, onUploaded, onBusy }: { slug: string; unavailable?: string; limit?: number; onUploaded?: (photo: UploadedPhoto) => void; onBusy?: (busy: boolean) => void }) {
  const camera = useRef<HTMLInputElement>(null);
  const urls = useRef(new Set<string>());
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [error, setError] = useState("");
  const [report, setReport] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [total, setTotal] = useState(0);
  useEffect(() => {
    const active = urls.current;
    return () => { active.forEach((url) => URL.revokeObjectURL(url)); active.clear(); };
  }, []);

  function removeUrl(url: string) {
    URL.revokeObjectURL(url);
    urls.current.delete(url);
  }

  function select(files: FileList | null) {
    if (progress !== null || !files?.length) return;
    const valid = [...files].filter((file) => formats.split(",").includes(file.type) && file.size > 0 && file.size <= 15 * 1024 * 1024);
    const room = Math.max(0, Math.min(batchLimit, limit) - photos.length);
    setError(valid.length !== files.length || valid.length > room
      ? "Selecione até 6 imagens JPEG, PNG ou WebP de até 15 MB por lote." : "");
    const selected = valid.slice(0, room).map((file) => {
      const url = URL.createObjectURL(file);
      urls.current.add(url);
      return { file, url, square: false, x: 50, y: 50, zoom: 1 };
    });
    setPhotos([...photos, ...selected]);
    setReport("");
  }

  function adjust(url: string, change: Partial<Photo>) {
    setPhotos((current) => current.map((photo) => photo.url === url ? { ...photo, ...change } : photo));
  }

  async function upload() {
    if (!photos.length || photos.length > limit || unavailable || progress !== null) return;
    onBusy?.(true);
    setProgress(0);
    setTotal(photos.length);
    setError("");
    setReport("");
    const remaining: Photo[] = [];
    const failures = new Set<string>();
    let finished = 0;
    for (const photo of photos) {
      try {
        const file = await preparePhoto(photo);
        const form = new FormData();
        form.set("image", file);
        const result = await changeMenuImage(slug, {}, form);
        if (!result.photo) throw new Error(result.error ?? "O serviço de imagens está indisponível. Tente novamente.");
        onUploaded?.(result.photo);
        removeUrl(photo.url);
      } catch (cause) {
        remaining.push(photo);
        failures.add(cause instanceof Error && (
          cause.message.startsWith("A imagem") || cause.message.startsWith("Use JPEG") ||
          cause.message === "O serviço de imagens está indisponível. Tente novamente."
        ) ? cause.message : "Não foi possível preparar ou enviar uma das fotos.");
      }
      setProgress(++finished);
    }
    setPhotos(remaining);
    setProgress(null);
    onBusy?.(false);
    const successes = photos.length - remaining.length;
    if (successes) setReport(successes === 1 ? "1 foto enviada." : `${successes} fotos enviadas.`);
    if (failures.size) setError([...failures].join(" "));
  }

  return <section className="photo-upload" aria-label="Enviar fotografias">
    {unavailable && <p role="status">{unavailable}</p>}
    {!unavailable && limit === 0 && <p>Limite de fotos deste produto atingido.</p>}
    <fieldset disabled={progress !== null || Boolean(unavailable) || limit === 0} className="photo-upload">
      <legend>Adicionar fotos à galeria</legend>
      <div className="photo-drop" onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
        event.preventDefault();
        select(event.dataTransfer.files);
      }}>
        <label>Escolher imagens<input type="file" multiple accept={formats} onChange={(event) => {
          select(event.currentTarget.files); event.currentTarget.value = "";
        }} /></label>
        <p>Arraste fotos ou selecione até seis por lote.</p>
        <input ref={camera} type="file" accept="image/jpeg" capture="environment" hidden onChange={(event) => {
          select(event.currentTarget.files); event.currentTarget.value = "";
        }} />
        <button type="button" className="button secondary" onClick={() => camera.current?.click()}>Usar câmera</button>
      </div>
      <ul className="photo-edit-grid">{photos.map((photo, index) => <li key={photo.url} className="panel">
        <strong>Foto {index + 1}</strong>
        <div className={photo.square ? "crop-window" : undefined}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="photo-preview" src={photo.url} alt={`Prévia da foto ${index + 1}`} style={photo.square ? {
            objectPosition: `${photo.x}% ${photo.y}%`, transformOrigin: `${photo.x}% ${photo.y}%`, transform: `scale(${photo.zoom})`,
          } : undefined} />
        </div>
        <label className="check-label"><input type="checkbox" checked={photo.square} onChange={(event) => adjust(photo.url, { square: event.target.checked })} /> Recorte quadrado</label>
        {photo.square && <>
          <label>Zoom da foto {index + 1}<input type="range" min="1" max="3" step=".1" value={photo.zoom} onChange={(event) => adjust(photo.url, { zoom: Number(event.target.value) })} /></label>
          <label>Posição horizontal<input type="range" min="0" max="100" value={photo.x} onChange={(event) => adjust(photo.url, { x: Number(event.target.value) })} /></label>
          <label>Posição vertical<input type="range" min="0" max="100" value={photo.y} onChange={(event) => adjust(photo.url, { y: Number(event.target.value) })} /></label>
        </>}
        <button className="button secondary" type="button" onClick={() => {
          removeUrl(photo.url); setPhotos((current) => current.filter((item) => item.url !== photo.url));
        }}>Remover do lote</button>
      </li>)}</ul>
      <button type="button" className="button" disabled={!photos.length || photos.length > limit || progress !== null} onClick={() => void upload()}>Enviar fotos</button>
    </fieldset>
    {progress !== null && <><progress aria-label="Progresso dos envios" value={progress} max={total} /><p role="status">{progress} de {total} fotos processadas.</p></>}
    {report && <p role="status">{report}</p>}
    {error && <p role="alert" className="error">{error}</p>}
  </section>;
}

export function MediaForm({ slug, id }: { slug: string; id: string }) {
  const [state, action, pending] = useActionState(changeMenuImage.bind(null, slug), {});
  return <form action={action} className="form" onSubmit={(event) => {
    if (!window.confirm("Excluir esta imagem da galeria?")) event.preventDefault();
  }}>
    <input type="hidden" name="id" value={id} />
    {state.message && <p role="status">{state.message}</p>}
    {state.error && <p role="alert" className="error">{state.error}</p>}
    <button className="button secondary" disabled={pending}>{pending ? "Aguarde…" : "Excluir imagem"}</button>
  </form>;
}
