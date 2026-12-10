import { expect, test, type Page } from "@playwright/test";
import { randomBytes } from "node:crypto";

const tag = randomBytes(5).toString("hex");
const slug = `hml-${tag}`;
const otherSlug = `hml-outro-${tag}`;
const password = randomBytes(24).toString("hex");

async function restaurant(page: Page, id: string) {
  await page.goto("/cadastro");
  await page.getByLabel("Nome fantasia").fill(`Teste HML ${id}`);
  await page.getByLabel("Razão social").fill(`Teste HML ${id} Ltda`);
  await page.getByLabel("CNPJ").fill("11.222.333/0001-81");
  await page.getByLabel("Endereço do cardápio").fill(id);
  await page.getByLabel("E-mail").fill(`${id}@example.test`);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Cadastrar restaurante" }).click();
  await expect(page).toHaveURL(new RegExp(`/painel/${id}$`));
}

async function read(page: Page, path: string) {
  return page.evaluate(async (resource) => {
    const response = await fetch(resource, { redirect: "manual", cache: "no-store" });
    return { status: response.status, body: response.ok && resource.endsWith(".csv") ? await response.text() : "" };
  }, path);
}

function observeMutations(page: Page) {
  page.on("response", (response) => {
    if (response.request().method() === "POST" && response.status() >= 400) {
      const ray = response.headers()["cf-ray"];
      const correlation = ray && /^[0-9a-f]{16,32}-[A-Z]{3}$/.test(ray) ? ` Ray ${ray}.` : "";
      const id = response.headers()["x-foodflow-request-id"];
      const request = id && /^[0-9a-f-]{36}$/.test(id) ? ` Requisição ${id}.` : "";
      console.log(`${new Date().toISOString()} · Mutação de homologação retornou HTTP ${response.status()}.${correlation}${request}`);
    }
  });
}

async function createProduct(page: Page) {
  await page.getByLabel("Nome", { exact: true }).fill("Produto HML");
  await page.getByLabel("Preço em reais").fill("8,50");
}

test("cadastro, sessão e isolamento entre restaurantes fictícios", async ({ page, browser, baseURL }) => {
  const otherContext = await browser.newContext({ baseURL, viewport: { width: 375, height: 812 } });
  observeMutations(page);
  console.log(`Identificadores de dados fictícios desta execução: ${slug}, ${otherSlug}.`);
  try {
    await test.step("cadastro, sessão e isolamento", async () => {
      await restaurant(page, slug);
      const other = await otherContext.newPage();
      await restaurant(other, otherSlug);
      for (const path of [`/painel/${slug}`, `/painel/${slug}/estoque.csv`, "/admin/relatorio.csv"]) {
        expect((await read(other, path)).status).toBe(404);
      }
      await page.goto("/painel");
      await page.getByRole("button", { name: "Sair" }).click();
      await expect(page).toHaveURL(/\/entrar$/);
      await page.goto(`/painel/${slug}`);
      await expect(page).toHaveURL(/\/entrar$/);
      await page.getByLabel("E-mail").fill(`${slug}@example.test`);
      await page.getByLabel("Senha").fill(password);
      await page.getByRole("button", { name: "Entrar", exact: true }).click();
      await page.getByRole("link", { name: `Teste HML ${slug}` }).click();
    });
  } finally {
    await otherContext.close();
  }
});

test("catálogo, responsividade e checkout sem pagamento", async ({ page, browser, baseURL }) => {
  const slug = `hml-cat-${tag}`;
  console.log(`Restaurante fictício: ${slug}.`);
  observeMutations(page);
  const otherContext = await browser.newContext({ baseURL, viewport: { width: 375, height: 812 } });
  try {
    await restaurant(page, slug);
    await otherContext.newPage();
    await test.step("catálogo, responsividade e cotação de checkout", async () => {
      const catalog = page.getByRole("link", { name: "Produtos e categorias" });
      if (await catalog.isVisible()) await catalog.click();
      await page.getByLabel("Nome da categoria").fill("Categoria HML");
      await page.getByRole("button", { name: "Criar categoria" }).click();
      await expect(page.getByRole("option", { name: "Categoria HML", exact: true }).first()).toHaveCount(1);
      await createProduct(page);
      await page.getByLabel("Categoria", { exact: true }).selectOption({ label: "Categoria HML" });
      await page.getByRole("button", { name: "Cadastrar produto" }).click();
      await expect(page.getByText("Editar Produto HML", { exact: true })).toBeVisible();

      const editor = page.getByText("Editar Produto HML", { exact: true }).locator("..");
      await editor.locator("summary").click();
      await editor.getByLabel("Preço em reais").fill("9,50");
      const [update] = await Promise.all([
        page.waitForResponse((response) => response.request().method() === "POST"
          && new URL(response.url()).pathname === `/painel/${slug}`),
        editor.getByRole("button", { name: "Salvar produto", exact: true }).click(),
      ]);
      expect(update.status()).toBeLessThan(400);

      const mobile = otherContext.pages()[0];
      await mobile.goto(`/cardapio/${slug}`);
      await expect(mobile.getByRole("heading", { name: "Produto HML" })).toBeVisible();
      expect(await mobile.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
      await mobile.getByRole("button", { name: "Adicionar uma unidade de Produto HML" }).click();
      await mobile.getByRole("link", { name: "Ver carrinho · 1 item" }).click();
      await mobile.getByRole("button", { name: "Conferir itens e preços" }).click();
      await expect(mobile.getByLabel("Total do pedido", { exact: true })).toHaveText(/9,50/);
    });
  } finally {
    await otherContext.close();
  }
});

test("equipe e acesso de cozinha", async ({ page, browser, baseURL }) => {
  const slug = `hml-acesso-${tag}`;
  console.log(`Restaurante fictício: ${slug}.`);
  observeMutations(page);
  const staffContext = await browser.newContext({ baseURL });
  try {
    await restaurant(page, slug);
    await test.step("equipe, permissão de cozinha e revogação", async () => {
      const staff = await staffContext.newPage();
      await staff.goto("/cadastro/equipe");
      await staff.getByLabel("E-mail").fill(`hml-equipe-${tag}@example.test`);
      await staff.getByLabel("Senha").fill(password);
      await staff.getByRole("button", { name: "Criar conta de equipe" }).click();
      const code = await staff.getByLabel("Código para entrar em uma equipe").inputValue();
      await page.getByRole("link", { name: "Equipe", exact: true }).click();
      await page.getByLabel("Código da conta").fill(code);
      await page.getByLabel("Função").selectOption("kitchen");
      await page.getByRole("button", { name: "Adicionar à equipe" }).click();
      await expect(page.getByText(`hml-equipe-${tag}@example.test`, { exact: true })).toBeVisible();
      expect((await read(staff, `/painel/${slug}/cozinha`)).status).toBe(200);
      expect((await read(staff, `/painel/${slug}/estoque.csv`)).status).toBe(404);
      await page.getByRole("button", { name: "Remover acesso" }).click();
      await expect(page.getByRole("status")).toHaveText("Equipe atualizada.");
      await expect(page.getByText(`hml-equipe-${tag}@example.test`, { exact: true })).toHaveCount(0);
      expect((await read(staff, `/painel/${slug}/cozinha`)).status).toBe(404);
    });
  } finally {
    await staffContext.close();
  }
});

test("estoque, CSV, ficha e custos", async ({ page }) => {
  const slug = `hml-estoque-${tag}`;
  console.log(`Restaurante fictício: ${slug}.`);
  observeMutations(page);
  await restaurant(page, slug);
  const catalog = page.getByRole("link", { name: "Produtos e categorias" });
  if (await catalog.isVisible()) await catalog.click();
  await createProduct(page);
  await page.getByRole("button", { name: "Cadastrar produto" }).click();
  await expect(page.getByText("Editar Produto HML", { exact: true })).toBeVisible();
    await test.step("estoque, CSV, ficha e custos", async () => {
      await page.goto(`/painel/${slug}/estoque`);
      await page.getByLabel("Nome do ingrediente").fill("Ingrediente HML");
      await page.getByRole("button", { name: "Cadastrar ingrediente" }).click();
      const movement = page.getByRole("heading", { name: "Movimento de ingrediente" }).locator("..");
      await movement.getByLabel("Quantidade").fill("1000");
      await movement.getByLabel("Custo total da compra em reais").fill("60,00");
      await movement.getByRole("button", { name: "Registrar movimento" }).click();
      await expect(page.getByText(/Ingrediente HML · 1.000 g · Mínimo/)).toBeVisible();
      const report = await read(page, `/painel/${slug}/estoque.csv`);
      expect(report.status).toBe(200);
      expect(report.body).toContain("Ingrediente HML;g;1000,000;0,000;não;60,00;1000,000");

      const recipe = page.getByRole("heading", { name: "Ficha técnica do produto" }).locator("..");
      await recipe.getByLabel("Rendimento em porções").fill("2");
      await recipe.getByLabel("Quantidade").fill("50");
      await recipe.getByRole("button", { name: "Salvar ficha técnica" }).click();
      const savedRecipe = page.getByText(/Produto HML · 2 porções/);
      await expect(savedRecipe).toBeVisible();
      await savedRecipe.click();
      await page.getByRole("link", { name: "Simular margem com esta ficha" }).click();
      await expect(page.getByLabel("Preço de venda")).toHaveValue("8,50");
      await expect(page.getByLabel("Custo total da receita")).toHaveValue("3,00");
    });
});
