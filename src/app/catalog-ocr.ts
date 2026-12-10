export async function recognizeMenu(pages: Blob[]) {
  const worker = new Worker(new URL("./catalog-ocr.worker.ts", import.meta.url), { type: "module" });
  try {
    return await new Promise<string>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("O reconhecimento excedeu 45 segundos.")), 45_000);
      worker.onmessage = ({ data }) => {
        clearTimeout(timeout);
        if (typeof data.text === "string") resolve(data.text);
        else reject(new Error("Não foi possível reconhecer o texto do arquivo."));
      };
      worker.onerror = () => {
        clearTimeout(timeout);
        reject(new Error("O navegador não conseguiu iniciar o reconhecimento."));
      };
      worker.postMessage(pages);
    });
  } finally { worker.terminate(); }
}

export async function ocrPhoto(file: File) {
  if (file.size > 6 * 1024 * 1024 || !file.size ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Selecione uma foto JPEG, PNG ou WebP de até 6 MiB.");
  }
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > 18_000_000) throw new Error("Escolha uma foto de até 18 megapixels.");
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Não foi possível preparar a foto.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await canvasBlob(canvas);
  } finally { bitmap.close(); }
}

export function canvasBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) =>
    blob ? resolve(blob) : reject(new Error("Não foi possível criar a imagem para leitura.")), "image/png"));
}
