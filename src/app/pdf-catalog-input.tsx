"use client";

import { canvasBlob, ocrPhoto, recognizeMenu } from "./catalog-ocr";
import { useState } from "react";
import { parseMenuLines, scannerCsv } from "@/lib/menu-scanner";

async function extractPdfText(file: File) {
  if (!file.size || file.size > 10 * 1024 * 1024) throw new Error("Escolha um PDF de até 10 MiB.");
  const pdf = await import("pdfjs-dist");
  const worker = new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
  const pdfWorker = pdf.PDFWorker.create({ port: worker });
  const task = pdf.getDocument({ data: await file.arrayBuffer(), worker: pdfWorker,
    disableFontFace: true, useWasm: false, isOffscreenCanvasSupported: false });
  async function readDocument() {
    if ((await task.promise).numPages > 15) throw new Error("Escolha um PDF com até 15 páginas.");
    const document = await task.promise;
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      let text = "";
      let lineY: number | undefined;
      for (const item of content.items) {
        if (!("str" in item)) continue;
        const y = item.transform[5];
        if (lineY !== undefined && Math.abs(y - lineY) > 2) text += "\n";
        if (item.str) text += item.str + (item.hasEOL ? "\n" : " ");
        lineY = item.hasEOL ? undefined : y;
      }
      pages.push(text.trim());
    }
    const text = pages.join("\n").trim();
    if (text) return { text };
    if (document.numPages > 4) throw new Error("PDF digitalizado aceita até quatro páginas.");
    const images: Blob[] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      const page = await document.getPage(pageNumber);
      const original = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(2, 1800 / Math.max(original.width, original.height)) });
      const canvas = window.document.createElement("canvas");
      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));
      await page.render({ canvas, viewport }).promise;
      images.push(await canvasBlob(canvas));
      canvas.width = canvas.height = 1;
      page.cleanup();
    }
    return { images };
  }
  let deadline: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([readDocument(), new Promise<never>((_, reject) => {
      deadline = setTimeout(() => reject(new Error("O PDF excedeu o tempo de leitura.")), 15_000);
    })]);
  } finally {
    clearTimeout(deadline);
    try { await task.destroy(); } finally {
      pdfWorker.destroy();
      worker.terminate();
    }
  }
}

export function PdfCatalogInput({ onReviewed }: { onReviewed: (file: File, source: "pdf" | "photo" | "text") => void }) {
  const [source, setSource] = useState<"pdf" | "photo" | "text">("text");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const rows = parseMenuLines(text);
  return <details>
    <summary>Extrair texto de PDF ou imagem</summary>
    <label>PDF com texto selecionável<input type="file" accept=".pdf,application/pdf" disabled={busy}
      onChange={async (event) => {
        const file = event.currentTarget.files?.[0];
        if (!file) return;
        setBusy(true);
        setSource("pdf");
        setError("");
        setText("");
        try {
          const extracted = await extractPdfText(file);
          const result = extracted.images ? await recognizeMenu(extracted.images) : extracted.text;
          if (!result) setError("Nenhum texto foi reconhecido no PDF.");
          else if (result.length > 24000) setError("O PDF tem texto demais. Separe o cardápio em partes menores.");
          else setText(result);
        } catch (cause) {
          setError(cause instanceof Error && cause.message.startsWith("PDF digitalizado")
            ? cause.message : "Não foi possível extrair o texto. Confira o formato, a nitidez e os limites do PDF.");
        } finally { setBusy(false); }
      }} /></label>
    <label>Foto ou captura de tela<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
      onChange={async (event) => {
        const file = event.currentTarget.files?.[0];
        if (!file) return;
        setBusy(true); setSource("photo"); setError(""); setText("");
        try {
          const result = await recognizeMenu([await ocrPhoto(file)]);
          if (!result || result.length > 24000) setError("Nenhum texto utilizável foi reconhecido. Tente outra imagem.");
          else setText(result);
        } catch { setError("Confira o formato, o limite de 6 MiB e a nitidez da imagem."); }
        finally { setBusy(false); }
      }} /></label>
    {busy && <p role="status">Lendo o documento no navegador…</p>}
    {error && <p role="alert">{error}</p>}
    <label>Texto para revisão<textarea value={text} onChange={(event) => setText(event.currentTarget.value)} maxLength={24000} rows={6} /></label>
    <p>Use uma linha por item, com nome e preço no final, como Pizza da casa R$ 39,90.</p>
    {rows.unresolved.length > 0 && <p>{rows.unresolved.length} linhas sem preço reconhecido ou com nome repetido serão ignoradas. Revise o texto antes de continuar.</p>}
    <button type="button" className="button secondary" disabled={!rows.products.length || rows.products.length > 200 || busy}
      onClick={() => onReviewed(new File([scannerCsv(rows.products)], "cardapio-revisado.csv", { type: "text/csv" }), source)}>
      Preparar {rows.products.length} itens para validação
    </button>
  </details>;
}
