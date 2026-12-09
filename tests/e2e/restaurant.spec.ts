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

  await page.goto("/painel/bistro-verde/planos");
  await page.getByLabel("Código do cupom").fill("VERDE10");
  await page.getByLabel("Valor do desconto").fill("10,00");
  await page.getByRole("button", { name: "Criar cupom" }).click();
  await expect(page.getByText("VERDE10 · R$")).toBeVisible();
  await page.goto("/checkout/bistro-verde");
  await page.getByLabel("Cupom").fill("verde10");
  await page.getByRole("button", { name: "Conferir itens e preços" }).click();
  await expect(page.getByText("Cupom VERDE10")).toContainText("10,00");
  await expect(page.getByLabel("Total do pedido", { exact: true })).toHaveText(/55,80/);

  await page.getByText("Guardar ou recuperar carrinho", { exact: true }).click();
  await page.getByRole("button", { name: "Gerar link do carrinho" }).click();
  const savedLink = page.getByLabel("Link de recuperação");
  await expect(savedLink).toBeVisible();
  const restored = await browser.newPage();
  await restored.goto(await savedLink.inputValue());
  await restored.getByText("Guardar ou recuperar carrinho", { exact: true }).click();
  await restored.getByRole("button", { name: "Recuperar carrinho pelo link" }).click();
  await restored.getByRole("button", { name: "Conferir itens e preços" }).click();
  await expect(restored.getByLabel("Total do pedido", { exact: true })).toHaveText(/65,80/);
  await restored.close();

  const other = await browser.newPage({ viewport: { width: 375, height: 812 } });
  await register(other, "bistro-azul", "Bistrô Azul");
  expect((await other.request.get(new URL("/admin/relatorio.csv", other.url()).href)).status()).toBe(404);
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

test("gerencia catálogo, revisa CSV, personaliza produto e abre o QR público", async ({ page }) => {
  await register(page, "bistro-catalogo", "Bistrô Catálogo");
  await page.getByLabel("Nome da categoria").fill("Pizzas");
  await page.getByRole("button", { name: "Criar categoria" }).click();
  await expect(page.getByText("Categoria criada.")).toBeVisible();
  await page.getByLabel("Nome", { exact: true }).fill("Marguerita artesanal");
  await page.getByLabel("Preço em reais").fill("32,90");
  await page.getByLabel("Ingredientes", { exact: true }).fill("Tomate, manjericão e queijo");
  await page.getByLabel("Categoria", { exact: true }).selectOption({ label: "Pizzas" });
  await page.getByLabel("Opções, tamanhos, sabores e adicionais").fill("escolha | Tamanho | Grande | 6,00");
  await page.getByRole("button", { name: "Cadastrar produto" }).click();
  await expect(page.getByText("Produto cadastrado.", { exact: true })).toBeVisible();
  await page.getByText("Editar Marguerita artesanal", { exact: true }).click();
  await page.getByRole("button", { name: "Duplicar como rascunho" }).click();
  await expect(page.getByText("Marguerita artesanal (cópia) · Não publicado")).toBeVisible();

  await page.getByLabel("Arquivo CSV").setInputFiles({
    name: "catalogo.csv", mimeType: "text/csv",
    buffer: Buffer.from("nome,descricao,ingredientes,preco,imagem,estoque,posicao,destaque,publicado\nFocaccia,Casa,Farinha,19.90,,3,1,nao,sim"),
  });
  await page.getByRole("button", { name: "Validar CSV" }).click();
  await expect(page.getByRole("button", { name: "Importar rascunhos" })).toBeVisible();
  await page.getByRole("button", { name: "Importar rascunhos" }).click();
  await expect(page.getByText("Focaccia · Não publicado")).toBeVisible();
  await page.getByRole("link", { name: "Prévia do catálogo" }).click();
  await expect(page.getByRole("heading", { name: "Focaccia" })).toBeVisible();
  await page.getByRole("link", { name: "Voltar ao painel" }).click();
  await page.getByRole("link", { name: "Ver cardápio" }).click();
  await expect(page.getByRole("heading", { name: "Focaccia" })).toHaveCount(0);
  await page.getByRole("button", { name: "QR Code", exact: true }).click();
  await expect(page.getByRole("img", { name: "QR Code do endereço público do cardápio" })).toBeVisible();
  await page.getByLabel("Filtrar por categoria").selectOption({ label: "Pizzas" });
  await page.getByLabel("Buscar no cardápio").fill("manjericao");
  await expect(page.getByRole("heading", { name: "Marguerita artesanal" })).toBeVisible();
  await page.getByRole("radio", { name: "Grande" }).check();
  await page.getByRole("button", { name: "Adicionar Marguerita artesanal" }).click();
  await page.getByRole("link", { name: "Ver carrinho · 1 item" }).click();
  await page.getByRole("button", { name: "Conferir itens e preços" }).click();
  await expect(page.getByText("Tamanho: Grande")).toBeVisible();
  await expect(page.getByText("Subtotal")).toContainText("38,90");
});

test("compara planos no navegador sem contratar", async ({ page }) => {
  await page.goto("/planos");
  await page.getByLabel("Pedidos pagos por mês").fill("1000");
  await expect(page.getByText("Plano mensal estimado mais econômico:")).toContainText("Unlimited");
});

test("proprietário concede e revoga acesso de cozinha sem expor a equipe", async ({ page, browser }) => {
  const employee = await browser.newPage();
  try {
    await register(page, "bistro-equipe", "Bistrô Equipe");
    await employee.goto("/cadastro/equipe");
    await employee.getByLabel("E-mail").fill("bistro-colega@example.test");
    await employee.getByLabel("Senha").fill(password);
    await employee.getByRole("button", { name: "Criar conta de equipe" }).click();
    await expect(employee).toHaveURL("/painel");
    await expect(employee.getByText("Sua conta ainda não possui restaurantes vinculados.")).toBeVisible();
    await page.getByRole("link", { name: "Equipe", exact: true }).click();
    const code = await employee.getByLabel("Código para entrar em uma equipe").inputValue();
    await page.getByLabel("Código da conta").fill(code);
    await page.getByLabel("Função").selectOption("kitchen");
    await page.getByRole("button", { name: "Adicionar à equipe" }).click();
    await expect(page.getByRole("status")).toHaveText("Equipe atualizada.");

    const origin = new URL(page.url()).origin;
    expect((await employee.request.get(origin + "/painel/bistro-equipe/equipe")).status()).toBe(404);
    expect((await employee.request.get(origin + "/painel/bistro-equipe/cozinha")).status()).toBe(200);
    await page.getByRole("button", { name: "Remover acesso" }).click();
    await expect(page.getByRole("heading", { name: "bistro-colega@example.test" })).toHaveCount(0);
    expect((await employee.request.get(origin + "/painel/bistro-equipe/cozinha")).status()).toBe(404);
    await employee.reload();
    await expect(employee.getByText("Sua conta ainda não possui restaurantes vinculados.")).toBeVisible();
  } finally {
    await employee.close();
  }
});
