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


it("extrai exportação Schema.org apenas com uma oferta em reais", () => {
  const item = { "@type": "MenuItem", name: "Sopa da casa", offers: { price: "18.50", priceCurrency: "BRL" } };
  const menu = { "@type": "Menu", hasMenuSection: { "@type": "MenuSection", name: "Sopas", hasMenuItem: item } };
  expect(readSmartCatalog(JSON.stringify(menu), "json")).toMatchObject({ values: [{ category: "Sopas", name: "Sopa da casa", priceCents: 1850 }] });
  expect(readSmartCatalog(JSON.stringify({ ...menu, hasMenuItem: { ...item, offers: { price: 18, priceCurrency: "USD" } } }), "json"))
    .toHaveProperty("error");
});
