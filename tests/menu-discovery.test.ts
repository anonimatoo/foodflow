import { expect, it } from "vitest";
import { menuRecommendations, menuSearch } from "../src/lib/menu-discovery";

it("reconhece termos sem acentos e combina campos na pesquisa", () => {
  expect(menuSearch("Artesanal  açÚcar")(["Artesanal", "Sem açúcar"])).toBe(true);
  expect(menuSearch("artesanal vegano")(["Artesanal", "Sem açúcar"])).toBe(false);
});

it("classifica complementos pelos pedidos e exclui produtos fora do catálogo, esgotados ou no carrinho", () => {
  const products = [
    { id: "lanche", stock: 4 }, { id: "batata", stock: null }, { id: "molho", stock: 2 }, { id: "bebida", stock: 0 },
  ];
  const pairs = [
    { first: "lanche", second: "molho", support: 2 }, { first: "batata", second: "lanche", support: 4 },
    { first: "lanche", second: "bebida", support: 6 }, { first: "lanche", second: "fora", support: 10 },
  ];
  expect(menuRecommendations(products, ["lanche"], pairs).map((item) => item.id)).toEqual(["batata", "molho"]);
  expect(menuRecommendations(products, ["lanche", "batata"], pairs).map((item) => item.id)).toEqual(["molho"]);
});
