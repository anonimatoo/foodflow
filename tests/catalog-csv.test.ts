import { expect, it } from "vitest";
import { inspectCatalogCsv } from "../src/lib/catalog-csv";
import { catalogProductInput } from "../src/lib/validation";
import { resolveOptions } from "../src/lib/product-options";

it("lê CSV com BOM, valores em BRL e campos entre aspas", () => {
  const header = "nome,descricao,ingredientes,preco,imagem,estoque,posicao,destaque,publicado";
  expect(inspectCatalogCsv('\uFEFF' + header + '\r\nPizza,"Tomate, queijo",Massa,"39,90",,2,1,sim,nao'))
    .toMatchObject({ values: [{ name: "Pizza", priceCents: 3990, stock: 2, isActive: false }] });
  expect(inspectCatalogCsv(header + '\nPizza,n,n,NaN,,0,1,sim,nao')).toHaveProperty("error");
});

it("valida escolhas obrigatórias e calcula adicionais com dados do catálogo", () => {
  const product = catalogProductInput.parse({
    name: "Pizza", description: "", price: "20,00", imageUrl: "",
    optionGroups: "escolha | Tamanho | Grande | 5,20\nadicional | Extras | Queijo | 3,00",
  });
  expect(resolveOptions(product.optionGroups, [])).toBeNull();
  expect(resolveOptions(product.optionGroups, [{ group: "Tamanho", label: "Gigante" }])).toBeNull();
  expect(resolveOptions(product.optionGroups, [{ group: "Tamanho", label: "Grande" }, { group: "Extras", label: "Queijo" }]))
    .toMatchObject([{ surchargeCents: 520 }, { surchargeCents: 300 }]);
});
