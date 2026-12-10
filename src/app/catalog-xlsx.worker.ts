import { Unzip, UnzipInflate, zipSync } from "fflate";
import { readSheet } from "read-excel-file/universal-single-thread";

const columns = new Set(["nome", "preco", "categoria", "descricao", "ingredientes", "imagem", "estoque",
  "posicao", "destaque", "opcoes", "combo", "preco_promocional", "inicio_promocao", "fim_promocao"]);

self.onmessage = async ({ data }: MessageEvent<ArrayBuffer>) => {
  try {
    if (data.byteLength > 2 * 1024 * 1024) throw new Error();
    const entries: Record<string, Uint8Array> = Object.create(null);
    const names = new Set<string>();
    let expanded = 0;
    const zip = new Unzip((entry) => {
      if (names.size >= 120 || names.has(entry.name) || !/^[A-Za-z0-9_./[\]-]+$/.test(entry.name) ||
          entry.name.split("/").includes("..") || entry.name.startsWith("/") ||
          /vbaProject|externalLinks|\.bin$/i.test(entry.name)) throw new Error();
      names.add(entry.name);
      const chunks: Uint8Array[] = [];
      let size = 0;
      entry.ondata = (error, chunk, final) => {
        if (error) throw error;
        expanded += chunk.length;
        if (expanded > 8 * 1024 * 1024) throw new Error();
        size += chunk.length;
        chunks.push(chunk);
        if (!final) return;
        const target = new Uint8Array(size);
        let offset = 0;
        for (const part of chunks) {
          target.set(part, offset);
          offset += part.length;
        }
        entries[entry.name] = target;
      };
      entry.start();
    });
    zip.register(UnzipInflate);
    const bytes = new Uint8Array(data);
    for (let start = 0; start < bytes.length; start += 16384) {
      const end = Math.min(bytes.length, start + 16384);
      zip.push(bytes.subarray(start, end), end === bytes.length);
    }
    if (!entries["[Content_Types].xml"] || !entries["xl/workbook.xml"]) throw new Error();
    const [header, ...content] = await readSheet(zipSync(entries, { level: 0 }));
    const keys = header?.map((cell) => String(cell ?? "").trim().toLowerCase()) ?? [];
    const unique = new Set(keys);
    if (unique.size !== keys.length || !unique.has("nome") || !unique.has("preco") ||
        keys.some((key) => !columns.has(key)) || content.length > 200) {
      self.postMessage({ error: "A primeira aba precisa de nome, preco e cabeçalhos do modelo, com até 200 produtos." });
      return;
    }
    const rows = content.filter((row) => row.some((cell) => cell != null)).map((row) =>
      Object.fromEntries(keys.flatMap((key, index) => row[index] == null ? [] :
        [[key, key === "destaque" ? row[index] === true || row[index] === "sim" : row[index]]])),
    );
    self.postMessage({ rows });
  } catch {
    self.postMessage({ error: "A planilha está inválida ou ultrapassa os limites de segurança." });
  }
};
