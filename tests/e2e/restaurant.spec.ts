import { expect, test, type Page } from "@playwright/test";

const password = "senha-local-de-teste";

async function register(page: Page, slug: string, name: string) {
  await page.goto("/cadastro");
  await page.getByLabel("Nome fantasia").fill(name);
  await page.getByLabel("Razão social").fill(name + " Ltda");
  await page.getByLabel("CNPJ").fill("11.222.333/0001-81");
  await page.getByLabel("Endereço do cardápio").fill(slug);
  await page.getByLabel("E-mail").fill(`${slug}@example.test`);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Cadastrar restaurante" }).click();
  await expect(page).toHaveURL(`/painel/${slug}`);
}

test("cadastro, cardápio responsivo, sessão e bloqueio entre restaurantes", async ({ page, browser }) => {
  await register(page, "bistro-verde", "Bistrô Verde");
  await page.getByLabel("Nome", { exact: true }).fill("Hambúrguer artesanal");
  await page.getByLabel("Descrição").fill("Pão brioche e queijo");
  await page.getByLabel("Preço em reais").fill("32,90");
  await page.getByRole("button", { name: "Cadastrar produto" }).click();
  await expect(page.getByText("Produto cadastrado.", { exact: true })).toBeVisible();
  await page.getByLabel("WhatsApp público").fill("+55 (11) 98765-4321");
  await page.getByRole("button", { name: "Salvar identidade visual" }).click();
  await expect(page.getByText("Identidade visual salva.", { exact: true })).toBeVisible();
  await expect(page.getByText("A configuração do sandbox está pendente.")).toBeVisible();
  await page.getByRole("link", { name: "Ver cardápio" }).click();
  await expect(page.getByRole("heading", { name: "Hambúrguer artesanal" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Falar pelo WhatsApp" })).toHaveAttribute("href", "https://wa.me/5511987654321");

  await page.getByRole("button", { name: "Adicionar uma unidade de Hambúrguer artesanal" }).click();
  await page.getByRole("button", { name: "Adicionar uma unidade de Hambúrguer artesanal" }).click();
  await page.getByRole("link", { name: "Ver carrinho · 2 itens" }).click();
  await expect(page).toHaveURL("/checkout/bistro-verde");
  await page.reload();
  await page.getByRole("button", { name: "Conferir itens e preços" }).click();
  await expect(page.getByText("Subtotal")).toContainText("65,80");

  const other = await browser.newPage({ viewport: { width: 375, height: 812 } });
  await register(other, "bistro-azul", "Bistrô Azul");
  const denied = await other.goto("/painel/bistro-verde");
  expect(denied?.status()).toBe(404);
  await other.goto("/cardapio/bistro-verde");
  await expect(other.getByRole("heading", { name: "Bistrô Verde" })).toBeVisible();
  expect(await other.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await other.goto("/cardapio/bistro-azul");
  await expect(other.getByText("O restaurante ainda não publicou produtos.")).toBeVisible();
  await other.goto("/checkout/bistro-azul");
  await expect(other.getByText("Seu carrinho está vazio.")).toBeVisible();
  await other.close();

  await page.goto("/painel");
  await page.getByRole("button", { name: "Sair" }).click();
  await page.goto("/painel/bistro-verde");
  await expect(page).toHaveURL("/entrar");
  await page.getByLabel("E-mail").fill("bistro-verde@example.test");
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("link", { name: "Bistrô Verde" })).toBeVisible();
});
