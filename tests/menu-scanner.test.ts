import { expect, it } from "vitest";
import { inspectCatalogCsv } from "../src/lib/catalog-csv";
import { parseMenuLines, scannerCsv } from "../src/lib/menu-scanner";

it("prepara preços a partir de texto revisável e sinaliza linhas ambíguas e duplicadas", () => {
  const result = parseMenuLines("Bebidas\nCafé ... R$ 9,50\nCafe 9,00\nPão, queijo R$ 16.90\nFeijão 0,00\nPizza 15");
  expect(result.unresolved).toEqual(["Bebidas", "Cafe 9,00", "Feijão 0,00", "Pizza 15"]);
  expect(inspectCatalogCsv(scannerCsv(result.products)).values).toMatchObject([
    { name: "Café", priceCents: 950, isActive: false },
    { name: "Pão, queijo", priceCents: 1690, isActive: false },
  ]);
});
