import { createWorker } from "tesseract.js";

self.onmessage = async ({ data: pages }: MessageEvent<Blob[]>) => {
  try {
    if (!pages.length || pages.length > 4) throw new Error();
    const root = new URL("/ocr-v7/", self.location.origin);
    const recognizer = await createWorker("por", 1, {
      workerPath: new URL("worker.min.js", root).href,
      corePath: new URL("tesseract-core-lstm.wasm.js", root).href,
      langPath: root.href,
      cacheMethod: "none",
      workerBlobURL: false,
      errorHandler: () => self.postMessage({ error: "O reconhecimento não pôde ser concluído neste navegador." }),
    });
    try {
      const texts: string[] = [];
      for (const page of pages) {
        const result = await recognizer.recognize(page);
        texts.push(result.data.text);
      }
      self.postMessage({ text: texts.join("\n").trim() });
    } finally { await recognizer.terminate(); }
  } catch {
    self.postMessage({ error: "O reconhecimento não pôde ser concluído neste navegador." });
  }
};
