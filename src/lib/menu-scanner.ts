import { stringify } from "csv-stringify/browser/esm/sync";
import { catalogCsvColumns } from "./catalog-csv-format";
import { priceInCents } from "./validation";

export function catalogNameKey(name: string) {
  return name.normalize("NFKD").replace(/\p{M}/gu, "").trim().replace(/\s+/g, " ").toLowerCase();
}

export function parseMenuLines(text: string) {
  const products: { name: string; price: string }[] = [];
  const unresolved: string[] = [];
  const names = new Set<string>();
  for (const input of text.split(/\r?\n/)) {
    const line = input.trim();
    if (!line) continue;
    const parts = /^(.{2,100}?)\s+(?:R\$\s*)?(\d{1,5}[,.]\d{2})$/.exec(line);
    if (parts && priceInCents(parts[2]) > 0) {
      const name = parts[1].replace(/[.·–—-]+$/g, "").trim();
      const key = catalogNameKey(name);
      if (name.length >= 2 && !names.has(key)) {
        products.push({ name, price: parts[2] });
        names.add(key);
        continue;
      }
    }
    unresolved.push(line);
  }
  return { products, unresolved };
}

export function scannerCsv(products: ReturnType<typeof parseMenuLines>["products"]) {
  return stringify([[...catalogCsvColumns], ...products.map(({ name, price }, index) => [
    name, "", "", price, "", "", index, "nao", "nao",
  ])]);
}
