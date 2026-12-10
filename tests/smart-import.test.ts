import { expect, it } from "vitest";
import { readSmartCatalog } from "../src/lib/smart-import";
import { menuTextColor } from "../src/lib/menu-theme";

it("rejeita JSON malformado, preço inválido e promoção incompleta", () => {
  for (const input of ["{", '[{"nome":"Pizza","preco":"a consultar"}]', '[{"nome":"Pizza","preco":35,"preco_promocional":20}]']) {
    expect(readSmartCatalog(input, "json")).toHaveProperty("error");
  }
  expect(readSmartCatalog('[{"nome":"Pizza","preco":"R$ 39,90","categoria":"Massas","descricao":"Forno a lenha"}]', "xlsx"))
    .toMatchObject({ values: [{ priceCents: 3990, category: "Massas", description: "Forno a lenha" }] });
});

it("seleciona texto preto ou branco conforme o contraste da cor escolhida", () => {
  expect(menuTextColor("#ffffff")).toBe("#000000");
  expect(menuTextColor("#17251f")).toBe("#ffffff");
  expect(menuTextColor("#808080")).toBe("#000000");
});
