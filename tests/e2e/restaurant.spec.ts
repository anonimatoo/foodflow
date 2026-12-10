import { strToU8, zipSync } from "fflate";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Client } from "pg";

const password = "senha-local-de-teste";

async function capture(page: Page, name: string) {
  const directory = process.env.FOODFLOW_SCREENSHOT_DIR;
  if (directory) await page.screenshot({ path: `${directory}/${name}.png`, caret: "initial", animations: "disabled" });
}

async function register(page: Page, slug: string, name: string) {
  await page.goto("/cadastro");
  await page.getByLabel("Nome fantasia").fill(name);
  await page.getByLabel("Razão social").fill(name + " Ltda");
  await page.getByLabel("CNPJ").fill("11.222.333/0001-81");
  await page.getByLabel("Endereço do cardápio").fill(slug);
  await page.getByLabel("E-mail").fill(`${slug}@example.test`);
  await page.locator("input[name=password]").fill(password);
  await page.getByRole("button", { name: "Cadastrar restaurante" }).click();
  await expect(page).toHaveURL(`/painel/${slug}`);
}

test("cadastro, cardápio responsivo, sessão e bloqueio entre restaurantes", async ({ page, browser }) => {
  await register(page, "bistro-verde", "Bistrô Verde");
  await page.getByRole("link", { name: "Produtos e categorias" }).click();
  await page.getByLabel("Nome", { exact: true }).fill("Hambúrguer artesanal");
  await page.getByLabel("Descrição").fill("Pão brioche e queijo");
  await page.getByLabel("Preço em reais").fill("32,90");
  await page.getByRole("button", { name: "Cadastrar produto" }).click();
  await expect(page.getByText("Produto cadastrado.", { exact: true })).toBeVisible();
  await capture(page, "cadastro-produto-premium");
  await page.getByRole("link", { name: "Configurações", exact: true }).click();
  await page.getByLabel("WhatsApp público").fill("+55 (11) 98765-4321");
  await page.getByRole("button", { name: "Salvar identidade visual" }).click();
  await expect(page.getByText("Identidade visual salva.", { exact: true })).toBeVisible();
  await expect(page.getByText("A configuração do sandbox está pendente.")).toBeVisible();
  await page.getByRole("link", { name: "Visão geral" }).click();
  await page.getByRole("link", { name: "Ver cardápio" }).click();
  await expect(page.getByRole("heading", { name: "Hambúrguer artesanal" })).toBeVisible();
  await capture(page, "cardapio-publico");
  await expect(page.getByRole("link", { name: "Falar pelo WhatsApp" })).toHaveAttribute("href", "https://wa.me/5511987654321");

  await page.getByRole("button", { name: "Adicionar uma unidade de Hambúrguer artesanal" }).click();
  await page.getByRole("button", { name: "Adicionar uma unidade de Hambúrguer artesanal" }).click();
  await page.getByRole("link", { name: "Ver carrinho · 2 itens" }).click();
  await expect(page).toHaveURL("/checkout/bistro-verde");
  await page.reload();
  await page.getByRole("button", { name: "Conferir itens e preços" }).click();
  await expect(page.getByText("Subtotal")).toContainText("65,80");
  await capture(page, "checkout");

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
  await page.locator("input[name=password]").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("link", { name: "Bistrô Verde" })).toBeVisible();
});

test("gerencia catálogo, revisa CSV, personaliza produto e abre o QR público", async ({ page }) => {
  await register(page, "bistro-catalogo", "Bistrô Catálogo");
  await page.getByRole("link", { name: "Produtos e categorias" }).click();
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
    await employee.locator("input[name=password]").fill(password);
    await employee.getByRole("button", { name: "Criar conta de equipe" }).click();
    await expect(employee).toHaveURL("/painel");
    await expect(employee.getByText("Sua conta ainda não possui restaurantes vinculados.")).toBeVisible();
    await page.getByRole("link", { name: "Equipe", exact: true }).click();
    await employee.getByText("Entrar em uma equipe", { exact: true }).click();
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

function textMenuPdf() {
  const stream = "BT /F1 12 Tf 72 740 Td (Pizza da Casa R$ 39,90) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  return assemblePdf(objects);
}

function assemblePdf(objects: string[]) {
  let doc = "%PDF-1.4\n";
  const offsets = objects.map((body, index) => {
    const offset = doc.length;
    doc += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = doc.length;
  doc += `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) doc += `${String(offset).padStart(10, "0")} 00000 n \n`;
  return Buffer.from(doc + `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
}

test("extrai texto de PDF no navegador, revisa preços e importa apenas rascunho", async ({ page }) => {
  await register(page, "bistro-pdf", "Bistrô PDF");
  await page.getByRole("link", { name: "Produtos e categorias" }).click();
  await page.getByLabel("Formato").selectOption("pdf");
  await page.getByText("Extrair texto de PDF ou imagem", { exact: true }).click();
  await page.getByLabel("PDF com texto selecionável").setInputFiles({
    name: "menu.pdf", mimeType: "application/pdf", buffer: textMenuPdf(),
  });
  const review = page.getByLabel("Texto para revisão");
  await expect(review).toHaveValue("Pizza da Casa R$ 39,90");
  await review.fill("Pizza da Casa R$ 42,90\nPIZZA DA CASA 41,00\nBebidas");
  await expect(page.getByText(/2 linhas sem preço reconhecido/)).toBeVisible();
  await page.getByRole("button", { name: "Preparar 1 itens para validação" }).click();
  await page.getByRole("button", { name: "Validar CSV" }).click();
  await expect(page.getByText("42,90", { exact: false }).first()).toBeVisible();
  await page.getByRole("button", { name: "Importar rascunhos" }).click();
  await expect(page.getByText("Pizza da Casa · Não publicado")).toBeVisible();
});

test("imprime comanda térmica do pedido pago e protege o documento entre restaurantes", async ({ page, browser }) => {
  await register(page, "bistro-comanda", "Bistrô Comanda");
  const orderId = randomUUID();
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const tenant = (await client.query("select id from tenants where slug = $1", ["bistro-comanda"])).rows[0].id;
    const product = (await client.query("insert into products(tenant_id, name, description, price_cents) values ($1, 'Risoto', '', 4200) returning id", [tenant])).rows[0].id;
    await client.query(`insert into orders(id, tenant_id, number, idempotency_key, request_hash, subtotal_cents,
      financial_status, operational_status, created_at, expires_at, checkout)
      values ($1, $2, 42, $3, 'fixture-comanda', 4200, 'approved', 'confirmed', now() - interval '45 minutes',
        now() + interval '1 hour', jsonb_build_object('modality', 'pickup', 'preparationMinutes', 20))`,
    [orderId, tenant, randomUUID()]);
    await client.query(`insert into order_items(tenant_id, order_id, product_id, product_name, notes, unit_price_cents, quantity)
      values ($1, $2, $3, 'Risoto', 'Sem queijo', 4200, 1)`, [tenant, orderId, product]);
  } finally {
    await client.end();
  }

  await page.getByRole("link", { name: "Painel da cozinha" }).click();
  await expect(page.getByRole("status")).toHaveText("1 pedido em atraso");
  const priorities = page.getByRole("button", { name: "Priorizar atrasados" });
  await priorities.click();
  await expect(priorities).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Imprimir comanda" }).click();
  const ticket = page.getByRole("article", { name: "Comanda de 80 mm" });
  await expect(ticket).toContainText("Risoto");
  await expect(ticket).toContainText("Sem queijo");
  await expect(ticket).toContainText("Documento não fiscal");
  await page.getByRole("link", { name: "58 mm" }).click();
  await expect(page.getByRole("article", { name: "Comanda de 58 mm" })).toBeVisible();
  const pdf = await page.pdf();
  expect(pdf.subarray(0, 4).toString()).toBe("%PDF");

  const other = await browser.newPage();
  try {
    await register(other, "bistro-outra-comanda", "Outro Bistrô");
    const response = await other.request.get(new URL(`/painel/bistro-outra-comanda/cozinha/comanda/${orderId}`, page.url()).href);
    expect(response.status()).toBe(404);
  } finally { await other.close(); }
});

test("simula margem de contribuição com os custos informados", async ({ page }) => {
  await register(page, "bistro-margem", "Bistrô Margem");
  await page.getByRole("link", { name: "Rentabilidade" }).click();
  for (const [label, value] of [
    ["Preço de venda", "15,00"], ["Desconto em reais", "1,00"], ["Custo total da receita", "10,01"],
    ["Embalagem por unidade", "2"], ["Taxas fixas por unidade", "0,50"], ["Porções por receita", "3"],
    ["Taxa de pagamento (%)", "2,5"], ["Imposto (%)", "5"], ["Comissão (%)", "12,5"],
  ]) await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByRole("button", { name: "Calcular margem" }).click();
  await expect(page.getByRole("status", { name: "Resultado da simulação" })).toContainText("5,36");
  await expect(page.getByRole("status", { name: "Resultado da simulação" })).toContainText("8,30");
});

test("registra e revoga agente local de impressão", async ({ page }) => {
  await register(page, "bistro-agente", "Bistrô Agente");
  await page.getByRole("link", { name: "Impressão", exact: true }).click();
  await page.getByLabel("Nome da impressora").fill("Térmica");
  await page.getByLabel("Setor", { exact: true }).fill("Cozinha");
  await page.getByLabel("Encaminhar automaticamente cada novo pedido aprovado").check();
  await page.getByRole("button", { name: "Registrar impressora" }).click();
  await expect(page.getByRole("status")).toHaveText("Impressora registrada.");
  const token = await page.getByLabel(/Chave do agente/).inputValue();
  const agent = new URL("/api/print-agent?action=claim", page.url()).href;
  const poll = () => page.request.post(agent, { headers: { Authorization: `Bearer ${token}` } });
  expect((await poll()).status()).toBe(204);
  await page.getByRole("button", { name: "Revogar acesso" }).click();
  await expect(page.getByText(/Revogada/)).toBeVisible();
  expect((await poll()).status()).toBe(401);
});

test("registra ingrediente e compra e usa a ficha no simulador", async ({ page }) => {
  await register(page, "bistro-ficha", "Bistrô Ficha");
  await page.getByRole("link", { name: "Produtos e categorias" }).click();
  await page.getByLabel("Nome", { exact: true }).fill("Café coado");
  await page.getByLabel("Preço em reais").fill("8,50");
  await page.getByRole("button", { name: "Cadastrar produto" }).click();
  await expect(page.getByText("Produto cadastrado.", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Estoque e fichas" }).click();
  await page.getByLabel("Nome do ingrediente").fill("Café em grão");
  await page.getByLabel("Estoque mínimo na unidade escolhida").fill("500");
  await page.getByRole("button", { name: "Cadastrar ingrediente" }).click();
  await expect(page.getByText("Abaixo do mínimo")).toBeVisible();
  const movement = page.getByRole("heading", { name: "Movimento de ingrediente" }).locator("..");
  await movement.getByLabel("Quantidade").fill("1000");
  await movement.getByLabel("Custo total da compra em reais").fill("60,00");
  await movement.getByRole("button", { name: "Registrar movimento" }).click();
  await expect(page.getByText("Abaixo do mínimo")).toHaveCount(0);
  const csv = await page.request.get("/painel/bistro-ficha/estoque.csv");
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toContain("Café em grão;g;1000,000;500,000;não;60,00;1000,000");
  const anonymous = await page.request.get("/painel/bistro-azul/estoque.csv");
  expect(anonymous.status()).toBe(404);
  const recipe = page.getByRole("heading", { name: "Ficha técnica do produto" }).locator("..");
  await recipe.getByLabel("Rendimento em porções").fill("2");
  await recipe.getByLabel("Quantidade").fill("50");
  await recipe.getByRole("button", { name: "Salvar ficha técnica" }).click();
  await page.getByText(/Café coado · 2 porções/).click();
  await page.getByRole("link", { name: "Simular margem com esta ficha" }).click();
  await expect(page.getByLabel("Custo total da receita")).toHaveValue("3,00");
  await expect(page.getByLabel("Porções por receita")).toHaveValue("2");
  await expect(page.getByLabel("Preço de venda")).toHaveValue("8,50");
});

test("painel premium adapta a navegação e as métricas a nove larguras", async ({ page }) => {
  await register(page, "cozinha-aurora", "Cozinha Aurora");
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const tenant = (await client.query("select id from tenants where slug = $1", ["cozinha-aurora"])).rows[0].id;
    const paidOrder = randomUUID();
    const product = (await client.query(
      "insert into products (tenant_id, name, description, price_cents) values ($1, 'Risoto de cogumelos', '', 6200) returning id", [tenant],
    )).rows[0].id;
    await client.query(`insert into orders (id, tenant_id, number, idempotency_key, request_hash, subtotal_cents,
      total_cents, financial_status, operational_status, expires_at) values
      ($1, $2, 1, $3, 'painel-local', 12400, 12400, 'approved', 'preparing', now() + interval '1 hour'),
      ($4, $2, 2, $5, 'painel-local', 6850, 6850, 'awaiting_payment', 'awaiting_payment', now() + interval '1 hour')`,
    [paidOrder, tenant, randomUUID(), randomUUID(), randomUUID()]);
    await client.query("insert into order_payments (tenant_id, order_id, seller_id, confirmed_at) values ($1, $2, 'fixture', now())", [tenant, paidOrder]);
    await client.query(`insert into order_items (tenant_id, order_id, product_id, product_name, unit_price_cents, quantity)
      values ($1, $2, $3, 'Risoto de cogumelos', 6200, 2)`, [tenant, paidOrder, product]);
    await client.query("insert into ingredients (tenant_id, name, unit, balance, minimum) values ($1, 'Cogumelos frescos', 'g', 400, 500)", [tenant]);
  } finally {
    await client.end();
  }
  await page.reload();
  await expect(page.getByRole("heading", { name: "Cozinha Aurora" })).toBeVisible();
  await expect(page.getByRole("article").filter({ hasText: "Confirmado hoje" })).toContainText("124,00");
  await expect(page.getByText("Pagamentos pendentes").locator("..")).toContainText("68,50");
  await expect(page.getByRole("list", { name: "Faturamento confirmado nos últimos sete dias" }).getByRole("listitem")).toHaveCount(7);
  await expect(page.getByText("Cogumelos frescos")).toBeVisible();
  await expect(page.getByText("Risoto de cogumelos")).toBeVisible();
  const images = process.env.FOODFLOW_SCREENSHOT_DIR;
  for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: width < 860 ? 844 : 1000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `largura ${width}`).toBeLessThanOrEqual(width);
    if (images && (width === 390 || width === 1440)) await page.screenshot({ path: `${images}/painel-${width}.png` });
  }
  await page.getByRole("button", { name: "Recolher menu" }).click();
  await expect(page.getByRole("button", { name: "Expandir menu" })).toBeVisible();
  await page.getByRole("button", { name: "Expandir menu" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Mais", exact: true }).click();
  await page.getByRole("button", { name: "Alternar tema" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-panel-theme", "dark");
  await page.getByRole("link", { name: "Guia de configuração" }).click();
  await expect(page.getByRole("progressbar", { name: "Progresso da configuração" })).toHaveAttribute("value", "3");
});


test("ordena fotos da galeria, escolhe a imagem principal e navega pelo cardápio", async ({ page }) => {
  await page.route("https://example.test/**", (route) => route.fulfill({ path: "public/foodflow-192.png", contentType: "image/png" }));
  await register(page, "bistro-foto", "Bistrô Foto");
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const tenant = (await client.query("select id from tenants where slug = $1", ["bistro-foto"])).rows[0].id;
    const photos = ["https://example.test/foto.webp", "https://example.test/corte.webp"];
    const ids = [randomUUID(), randomUUID()];
    for (const [index, photo] of photos.entries()) {
      await client.query(
        "insert into menu_assets (id, tenant_id, public_id, url, thumbnail_url) values ($1, $2, $3, $4, $4)",
        [ids[index], tenant, `fixture-${randomUUID()}`, photo],
      );
    }
    await page.getByRole("link", { name: "Produtos e categorias" }).click();
    await page.getByLabel("Nome", { exact: true }).fill("Pão da casa");
    await page.getByLabel("Preço em reais").fill("12,00");
    for (const id of ids) {
      await page.getByLabel("Escolher da galeria").selectOption(id);
      await page.getByRole("button", { name: "Adicionar foto", exact: true }).click();
    }
    await page.getByRole("button", { name: "Tornar principal" }).click();
    if (process.env.FOODFLOW_SCREENSHOT_DIR) {
      await page.getByRole("group", { name: "Fotos do produto" }).screenshot({ path: `${process.env.FOODFLOW_SCREENSHOT_DIR}/fotos-produto.png` });
    }
    await page.getByRole("button", { name: "Cadastrar produto" }).click();
    await expect(page.getByRole("status")).toHaveText("Produto cadastrado.");
    const saved = await client.query("select image_url, photo_urls from products where tenant_id = $1 and name = $2", [tenant, "Pão da casa"]);
    expect(saved.rows[0]).toMatchObject({ image_url: photos[1], photo_urls: [photos[1], photos[0]] });
    await page.goto("/cardapio/bistro-foto");
    await page.getByRole("button", { name: "Próxima foto de Pão da casa" }).click();
    await expect(page.getByText("2 / 2")).toBeVisible();
  } finally {
    await client.end();
  }
});


test("prepara lote de fotos e permite recortar pelo teclado", async ({ page }) => {
  await register(page, "bistro-editor", "Bistrô Editor");
  await page.getByRole("link", { name: "Galeria de imagens" }).click();
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 300;
    canvas.height = 200;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#096145";
    context.fillRect(0, 0, 300, 200);
    context.fillStyle = "#91ebbe";
    context.fillRect(25, 25, 125, 100);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("Escolher imagens").setInputFiles(["primeira", "segunda"].map((name) =>
    ({ name: name + ".png", mimeType: "image/png", buffer: Buffer.from(png, "base64") }),
  ));
  await expect(page.getByRole("img", { name: /Prévia da foto/ })).toHaveCount(2);
  const crop = page.getByRole("checkbox", { name: "Recorte quadrado" }).first();
  await crop.focus();
  await page.keyboard.press("Space");
  const zoom = page.getByRole("slider", { name: "Zoom da foto 1" });
  await zoom.focus();
  await page.keyboard.press("ArrowRight");
  expect(Number(await zoom.inputValue())).toBeGreaterThan(1);
  if (process.env.FOODFLOW_SCREENSHOT_DIR) {
    await page.getByRole("region", { name: "Enviar fotografias" }).screenshot({ path: `${process.env.FOODFLOW_SCREENSHOT_DIR}/editor-fotos.png` });
  }
});

test("PWA disponibiliza aviso offline sem criar cache", async ({ page, context }) => {
  await page.goto("/");
  const manifest = await page.request.get("/manifest.webmanifest");
  expect(await manifest.json()).toMatchObject({ display: "standalone", start_url: "/" });
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/foodflow-sw.js");
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  try {
    const offline = await page.reload();
    expect(offline?.status()).toBe(503);
    await expect(page.getByRole("heading", { name: "Sem conexão" })).toBeVisible();
    expect(await page.evaluate(() => caches.keys())).toEqual([]);
  } finally {
    await context.setOffline(false);
  }
});


test("Smart Import lê XLSX no navegador, revisa o lote e desfaz rascunhos", async ({ page }) => {
  const workbook = zipSync(Object.fromEntries(Object.entries({
    "[Content_Types].xml": '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    "_rels/.rels": '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml": '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Menu" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml": '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>nome</t></is></c><c r="B1" t="inlineStr"><is><t>preco</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Risoto de abóbora</t></is></c><c r="B2"><v>38.5</v></c></row></sheetData></worksheet>',
  }).map(([name, xml]) => [name, strToU8(xml)])));
  await register(page, "bistro-planilha", "Bistrô Planilha");
  await page.getByRole("link", { name: "Produtos e categorias" }).click();
  await page.getByLabel("Formato").selectOption("xlsx");
  await page.getByLabel("Arquivo XLSX").setInputFiles({ name: "invalido.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from("invalido") });
  await expect(page.locator(".smart-import").getByRole("alert")).toContainText("planilha está inválida");
  await page.getByLabel("Arquivo XLSX").setInputFiles({
    name: "menu.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: Buffer.from(workbook),
  });
  await page.getByRole("button", { name: "Validar arquivo" }).click();
  await expect(page.getByText("Risoto de abóbora", { exact: false })).toBeVisible();
  if (process.env.FOODFLOW_SCREENSHOT_DIR) {
    await page.locator(".smart-import").screenshot({ path: `${process.env.FOODFLOW_SCREENSHOT_DIR}/smart-import.png` });
  }
  await page.getByText("Corrigir produto 1", { exact: true }).click();
  await page.getByLabel("Preço em reais do registro 1").fill("39,90");
  await page.getByLabel("Descrição do registro 1").fill("Descrição revisada");
  await page.getByRole("button", { name: "Importar rascunhos" }).click();
  await expect(page.getByText("Correções conferidas. Confirme a importação dos rascunhos.")).toBeVisible();
  await expect(page.getByText("Risoto de abóbora · Não publicado")).toHaveCount(0);
  await page.getByRole("button", { name: "Importar rascunhos" }).click();
  await expect(page.getByText("Risoto de abóbora · Não publicado")).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Desfazer importação" }).click();
  await expect(page.getByText("Risoto de abóbora · Não publicado")).toHaveCount(0);
});

test("persiste tema por restaurante e exibe seletor de fotos no formulário mobile", async ({ page }) => {
  await register(page, "bistro-tema", "Bistrô Tema");
  await page.getByRole("link", { name: "Configurações", exact: true }).click();
  await page.getByLabel("Tema inicial").selectOption({ label: "Gourmet Luxo" });
  await page.getByRole("combobox", { name: "Exibição", exact: true }).selectOption("list");
  if (process.env.FOODFLOW_SCREENSHOT_DIR) {
    await page.locator(".theme-editor-grid").screenshot({ path: `${process.env.FOODFLOW_SCREENSHOT_DIR}/editor-tema.png` });
  }
  await page.getByRole("button", { name: "Salvar tema" }).click();
  await expect(page.getByText("Tema salvo e aplicado ao cardápio.")).toBeVisible();
  await page.goto("/cardapio/bistro-tema");
  await expect(page.locator(".themed-menu")).toHaveAttribute("data-layout", "list");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/painel/bistro-tema?secao=catalogo");
  await page.getByText("Adicionar fotografias", { exact: true }).click();
  await expect(page.getByLabel("Escolher imagens")).toBeVisible();
  await expect(page.getByRole("button", { name: "Usar câmera" })).toBeVisible();
  await page.getByLabel("Escolher imagens").setInputFiles("public/foodflow-192.png");
  await expect(page.getByRole("img", { name: "Prévia da foto 1" })).toBeVisible();
  if (process.env.FOODFLOW_SCREENSHOT_DIR) {
    await page.getByRole("group", { name: "Fotos do produto" }).screenshot({ path: `${process.env.FOODFLOW_SCREENSHOT_DIR}/seletor-mobile.png` });
  }
});

test("reconhece o texto de uma foto local e PDF digitalizado sem enviar imagens", async ({ page, context }) => {
  test.setTimeout(60_000);
  await register(page, "bistro-ocr", "Bistrô OCR");
  await page.getByRole("link", { name: "Produtos e categorias" }).click();
  await page.getByLabel("Formato").selectOption("pdf");
  await page.getByText("Extrair texto de PDF ou imagem", { exact: true }).click();
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 950; canvas.height = 180;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "black"; ctx.font = "56px Arial"; ctx.fillText("Pizza da casa R$ 39,90", 30, 110);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const external: string[] = [];
  const origin = new URL(page.url()).origin;
  await context.route("**/*", (route) => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  await page.getByLabel("Foto ou captura de tela").setInputFiles({
    name: "cardapio.png", mimeType: "image/png", buffer: Buffer.from(png, "base64"),
  });
  await expect(page.getByLabel("Texto para revisão")).toHaveValue(/Pizza da casa.*39,90/i, { timeout: 20_000 });

  const jpeg = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 950; canvas.height = 180;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "black"; ctx.font = "56px Arial"; ctx.fillText("Canja R$ 15,90", 30, 110);
    return canvas.toDataURL("image/jpeg").split(",")[1];
  });
  const image = Buffer.from(jpeg, "base64").toString("hex") + ">";
  const drawing = "q 950 0 0 180 0 0 cm /Photo Do Q";
  const scanned = assemblePdf([
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 950 180] /Resources << /XObject << /Photo 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${drawing.length} >>\nstream\n${drawing}\nendstream`,
    `<< /Type /XObject /Subtype /Image /Width 950 /Height 180 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length ${image.length} >>\nstream\n${image}\nendstream`,
  ]);
  await page.getByLabel("PDF com texto selecionável").setInputFiles({ name: "cardapio.pdf", mimeType: "application/pdf", buffer: scanned });
  await expect(page.getByLabel("Texto para revisão")).toHaveValue(/Canja.*15,90/i, { timeout: 20_000 });
  expect(external).toEqual([]);
});

test("abre atalhos premium e simula o WhatsApp sem enviar mensagens", async ({ page }) => {
  await register(page, "bistro-premium", "Bistrô Premium");
  await page.getByRole("link", { name: "Pedidos", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Nenhum pedido registrado" })).toBeVisible();
  await capture(page, "pedidos-premium");
  await page.getByRole("link", { name: "Pagamentos de teste", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mercado Pago" })).toBeVisible();
  await capture(page, "mercado-pago");
  await page.getByRole("link", { name: "Central WhatsApp", exact: true }).click();
  await page.getByLabel("Mensagem de teste").fill("Quero falar com um atendente");
  await page.getByRole("button", { name: "Simular resposta" }).click();
  await expect(page.getByRole("status")).toContainText("Bistrô Premium");
  await capture(page, "whatsapp-premium");
  await page.getByRole("navigation", { name: "Módulos" }).getByRole("link", { name: "Smart Import" }).click();
  await expect(page.getByRole("heading", { name: "Smart Import" })).toBeVisible();
  await page.getByRole("navigation", { name: "Módulos" }).getByRole("link", { name: "Theme Studio" }).click();
  await expect(page.getByRole("heading", { name: "Theme Studio" })).toBeVisible();
});

test("valida e captura as 12 interfaces Ultimate em desktop e mobile", async ({ page }) => {
  test.setTimeout(90_000);
  const slug = "cantina-demonstracao";
  const restaurant = "Cantina Demonstração";
  const base = `/painel/${slug}`;
  async function evidence(path: string, file: string, heading: string) {
    for (const [mode, width, height] of [["desktop", 1440, 1000], ["mobile", 390, 844]] as const) {
      await page.setViewportSize({ width, height });
      await page.goto(path);
      await expect(page.getByRole("heading", { name: heading, exact: true }).first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${file} ${mode}`).toBeLessThanOrEqual(width);
      await capture(page, `${file}-${mode}`);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
  }

  await evidence("/", "01-landing", "Seu restaurante vendendo mais. Sua operação trabalhando melhor.");
  await page.getByRole("link", { name: "Ver demonstração" }).click();
  await page.getByText("Lanches", { exact: true }).click();
  await expect(page.getByText("Hambúrguer artesanal · Pão brioche, queijo e salada.")).toBeVisible();
  await evidence("/entrar", "02-autenticacao", "Entrar");
  await page.getByRole("button", { name: "Mostrar senha" }).click();
  await expect(page.getByLabel("Senha", { exact: true })).toHaveAttribute("type", "text");
  await evidence("/cadastro", "02-cadastro-estabelecimento", "Cadastre seu restaurante");

  await register(page, slug, restaurant);
  await page.goto(base + "/catalogo/novo");
  await page.getByRole("button", { name: "Cadastrar produto" }).click();
  await expect(page.getByLabel("Nome", { exact: true })).toBeFocused();
  await page.getByLabel("Nome", { exact: true }).fill("Hambúrguer Demonstração");
  await page.getByRole("button", { name: "Fotografias", exact: true }).click();
  await expect(page.getByRole("group", { name: "Fotos do produto" })).toBeVisible();
  await page.getByRole("button", { name: "Geral", exact: true }).click();
  await expect(page.getByLabel("Nome", { exact: true })).toHaveValue("Hambúrguer Demonstração");
  await page.getByRole("button", { name: "Cadastrar produto" }).click();
  await expect(page.getByLabel("Preço em reais")).toBeFocused();
  await page.getByLabel("Preço em reais").fill("29,90");
  await page.getByRole("button", { name: "Cadastrar produto" }).click();
  await expect(page.getByRole("status")).toContainText("Produto cadastrado");

  const connection = new Client({ connectionString: process.env.DATABASE_URL });
  await connection.connect();
  try {
    const tenant = (await connection.query("select id from tenants where slug = $1", [slug])).rows[0].id;
    await connection.query("update products set image_url = $1 where tenant_id = $2", ["/premium-kitchen.webp", tenant]);
    await connection.query("insert into tenant_settings (tenant_id, banner_url) values ($1, $2)", [tenant, "/premium-kitchen.webp"]);
    const order = await connection.query(`insert into orders (tenant_id, number, idempotency_key, request_hash,
      subtotal_cents, total_cents, financial_status, operational_status, expires_at)
      values ($1, 1, $2, 'fixture-ultimate', 2990, 2990, 'approved', 'confirmed', now() + interval '1 hour') returning id`, [tenant, randomUUID()]);
    await connection.query("insert into order_payments (tenant_id, order_id, seller_id, confirmed_at) values ($1, $2, 'fixture', now())", [tenant, order.rows[0].id]);
    await connection.query(`insert into order_items (tenant_id, order_id, product_id, product_name, unit_price_cents, quantity)
      select tenant_id, $2, id, name, price_cents, 1 from products where tenant_id = $1`, [tenant, order.rows[0].id]);
  } finally { await connection.end(); }

  await page.goto("/painel");
  await page.getByRole("link", { name: "Novo restaurante" }).click();
  await page.getByLabel("Nome fantasia").fill("Segunda Unidade Demonstração");
  await page.getByLabel("Razão social").fill("Segunda Unidade Demonstração Ltda");
  await page.getByLabel("CNPJ").fill("11.222.333/0001-81");
  await page.getByLabel("Endereço do cardápio").fill("segunda-unidade-demo");
  await page.getByRole("button", { name: "Cadastrar unidade" }).click();
  await expect(page).toHaveURL("/painel/segunda-unidade-demo");
  await evidence("/painel", "03-business-hub", "Meus restaurantes");
  await expect(page.getByRole("link", { name: restaurant })).toBeVisible();
  await expect(page.getByRole("link", { name: "Segunda Unidade Demonstração" })).toBeVisible();
  await page.getByRole("searchbox", { name: "Buscar restaurante" }).fill("restaurante inexistente");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page.getByText("Nenhum restaurante corresponde à busca.")).toBeVisible();
  await evidence(base, "04-dashboard", restaurant);
  await evidence(base + "/catalogo", "05-catalogo", "Catálogo de produtos");
  await page.getByRole("searchbox", { name: "Buscar produto" }).fill("demonstr");
  await expect(page.getByRole("heading", { name: "Hambúrguer Demonstração" })).toBeVisible();
  const editor = await page.getByRole("link", { name: "Editar Hambúrguer Demonstração" }).getAttribute("href");
  expect(editor).toBeTruthy();
  await evidence(editor!, "06-editor-produto", "Editar Hambúrguer Demonstração");
  await evidence(base + "?secao=importar", "07-smart-import", "Smart Import");
  await page.getByRole("button", { name: "Excel Planilhas XLSX" }).click();
  await expect(page.getByLabel("Arquivo XLSX")).toBeVisible();
  await evidence(base + "?secao=tema", "08-theme-studio", "Theme Studio");
  await expect(page.getByRole("heading", { name: "Hambúrguer Demonstração" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Prévia", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Hambúrguer Demonstração" })).toBeVisible();
  await capture(page, "08-theme-studio-previa-mobile");
  await evidence(base + "?secao=whatsapp", "09-whatsapp-robo", "Central WhatsApp");
  await page.getByRole("button", { name: "Consultar pedido", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(restaurant);
  await evidence(base + "/pagamentos", "10-mercado-pago", "Pagamentos de teste");
  await expect(page.getByText("Nenhuma conta de teste conectada.")).toBeVisible();
  await evidence(base + "/pedidos", "11-pedidos-cozinha", "Pedidos");
  await page.getByLabel("Etapa", { exact: true }).selectOption({ label: "Confirmados" });
  await page.getByRole("button", { name: "Filtrar pedidos" }).click();
  await page.getByText("Itens do pedido", { exact: true }).click();
  await expect(page.getByText("1 × Hambúrguer Demonstração")).toBeVisible();
  await evidence(`/cardapio/${slug}`, "12-cardapio-publico", restaurant);
  await page.getByRole("button", { name: "Adicionar uma unidade de Hambúrguer Demonstração" }).click();
  await page.getByRole("link", { name: /Ver carrinho/ }).click();
  await capture(page, "checkout-ultimate");
  await page.goto(base + "/estoque");
  await capture(page, "estoque-ultimate");
  await page.goto(base + "?secao=configuracoes");
  await capture(page, "configuracoes-ultimate");
  await page.goto(base + "/imagens");
  await capture(page, "midia-ultimate");
});

test("busca categorias, recomenda compras do próprio cardápio e recalcula o carrinho", async ({ page }) => {
  const slug = "cantina-descoberta";
  await register(page, slug, "Cantina Descoberta");
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const tenant = (await client.query("select id from tenants where slug = $1", [slug])).rows[0].id;
    const category = (await client.query(
      "insert into menu_categories (tenant_id, name) values ($1, 'Lanches artesanais') returning id", [tenant],
    )).rows[0].id;
    const [burger, fries, soldOut] = (await client.query(`
      insert into products (tenant_id, name, description, price_cents, category_id, option_groups, stock)
      values ($1, 'Hambúrguer da casa', '', 2000, $2, $3::jsonb, null),
        ($1, 'Batatas rústicas', '', 800, null, '[]', null), ($1, 'Sobremesa esgotada', '', 500, null, '[]', 0)
      returning id, name, price_cents`, [tenant, category,
        JSON.stringify([{ name: "Adicionais", kind: "addon", choices: [{ label: "Molho extra", surchargeCents: 300 }] }]),
      ])).rows;
    await client.query("insert into tenant_settings (tenant_id, preparation_minutes, delivery_fee_cents) values ($1, 20, 700)", [tenant]);
    for (const [number, status] of [[1, "approved"], [2, "approved"], [3, "refused"]] as const) {
      const id = randomUUID();
      await client.query(`insert into orders (id, tenant_id, number, idempotency_key, request_hash,
        subtotal_cents, total_cents, financial_status, operational_status, expires_at)
        values ($1, $2, $3, $4, 'fixture-descoberta', 3300, 3300, $5, 'confirmed', now() + interval '1 hour')`,
        [id, tenant, number, randomUUID(), status]);
      await client.query("insert into order_payments (tenant_id, order_id, seller_id, confirmed_at) values ($1, $2, 'fixture', now())", [tenant, id]);
      for (const item of [burger, fries, soldOut]) {
        await client.query(`insert into order_items (tenant_id, order_id, product_id, product_name, unit_price_cents, quantity)
          values ($1, $2, $3, $4, $5, 1)`, [tenant, id, item.id, item.name, item.price_cents]);
      }
    }
  } finally {
    await client.end();
  }

  await page.goto(`/painel/${slug}?secao=guia`);
  await expect(page.getByRole("progressbar", { name: "Progresso da configuração do cardápio" })).toHaveAttribute("value", "4");
  await expect(page.getByText("Nenhuma autorização de teste.")).toBeVisible();
  await expect(page.getByText("Aguardando o primeiro contato de um agente ativo.")).toBeVisible();

  await page.goto(`/cardapio/${slug}`);
  const search = page.getByRole("searchbox", { name: "Buscar no cardápio" });
  await search.fill("artesanais hamburguer");
  await expect(page.getByRole("heading", { name: "Hambúrguer da casa" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Batatas rústicas" })).toHaveCount(0);
  await page.getByRole("button", { name: "Adicionar Hambúrguer da casa", exact: true }).click();
  await expect(page.locator(".cart-bar-summary")).toContainText("R$ 20,00");
  await page.getByRole("checkbox", { name: /Molho extra/ }).check();
  await page.getByRole("button", { name: "Atualizar opções de Hambúrguer da casa" }).click();
  await expect(page.getByRole("link", { name: "Ver carrinho · 1 item" })).toBeVisible();
  await expect(page.locator(".cart-bar-summary")).toContainText("R$ 23,00");
  await search.clear();
  const suggestions = page.getByRole("complementary", { name: "Combine com seu pedido" });
  await expect(suggestions.getByRole("link", { name: "Batatas rústicas" })).toBeVisible();
  await expect(suggestions.getByText("Sobremesa esgotada")).toHaveCount(0);
  await page.getByRole("link", { name: "Ver carrinho · 1 item" }).click();
  await page.getByRole("button", { name: "Conferir itens e preços" }).click();
  await expect(page.getByLabel("Total do pedido")).toHaveText(/23,00/);
  await page.getByLabel("Receber pedido").selectOption("delivery");
  await expect(page.getByLabel("Total do pedido")).toHaveText(/30,00/);
  await expect(page.getByText("Pedidos e pagamentos online ainda estão indisponíveis neste checkout.")).toBeVisible();
});

test("conta do consumidor recupera acesso, guarda endereço e protege pedidos e favoritos", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const slug = "cantina-conta-demo";
  const otherSlug = "cantina-outra-demo";
  const email = "cliente-ficticio@example.test";
  const nextPassword = "nova-senha-local-de-teste";
  const base = `/cardapio/${slug}`;
  const accessPath = base + "/conta/acesso";
  await register(page, slug, "Cantina Conta Demonstração");
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  let orderId: string;
  try {
    const { rows: [shop] } = await db.query("select id from tenants where slug = $1", [slug]);
    await db.query("insert into tenants (slug, trade_name, legal_name, cnpj) values ($1, 'Outra loja', 'Outra loja', '11222333000181')", [otherSlug]);
    const { rows: [product] } = await db.query(`insert into products (tenant_id, name, description, price_cents, promotional_price_cents, promo_starts_at, promo_ends_at)
      values ($1, 'Combo Demonstração', '', 3000, 2500, now() - interval '1 hour', now() + interval '1 day') returning id`, [shop.id]);
    await db.query("insert into products (tenant_id, name, description, price_cents) values ($1, 'Suco Demonstração', '', 800)", [shop.id]);
    await db.query("update products set image_url = '/premium-kitchen.webp' where id = $1", [product.id]);
    await db.query("insert into tenant_settings (tenant_id, banner_url) values ($1, '/premium-kitchen.webp')", [shop.id]);
    await page.goto(base);
    await expect(page.getByRole("heading", { name: "Combo Demonstração" })).toBeVisible();
    await page.getByRole("button", { name: "Ofertas do cardápio" }).click();
    await expect(page.getByRole("heading", { name: "Suco Demonstração" })).toHaveCount(0);
    await page.getByRole("link", { name: "Minha conta", exact: true }).click();
    await expect(page).toHaveURL(accessPath);
    await page.getByRole("link", { name: "Criar conta", exact: true }).click();
    await page.getByLabel("Nome", { exact: true }).fill("Cliente Demonstração");
    await page.getByLabel("E-mail", { exact: true }).fill(email);
    await page.getByLabel("Senha", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Cadastrar", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Guarde seu código de recuperação" })).toBeVisible();
    const code = await page.getByLabel("Código de recuperação").inputValue();
    expect(code.length).toBe(64);
    await page.getByRole("link", { name: "Abrir minha conta" }).click();
    await expect(page.getByRole("heading", { name: "Minha conta" })).toBeVisible();
    const { rows: [consumer] } = await db.query("select id from consumers where tenant_id = $1 and email = $2", [shop.id, email]);
    orderId = randomUUID();
    await db.query(`insert into orders (id, tenant_id, number, idempotency_key, request_hash, subtotal_cents, total_cents,
      consumer_private, financial_status, operational_status, expires_at)
      values ($1, $2, 1, $3, 'fixture-conta', 3000, 3000, true, 'approved', 'completed', now() + interval '1 hour')`,
      [orderId, shop.id, randomUUID()]);
    await db.query("insert into consumer_orders (tenant_id, consumer_id, order_id) values ($1, $2, $3)", [shop.id, consumer.id, orderId]);
    await db.query("insert into order_payments (tenant_id, order_id, seller_id) values ($1, $2, 'fixture')", [shop.id, orderId]);
    await db.query(`insert into order_items (tenant_id, order_id, product_id, product_name, unit_price_cents, quantity)
      values ($1, $2, $3, 'Combo Demonstração', 3000, 1)`, [shop.id, orderId, product.id]);

    await page.getByText("Adicionar endereço", { exact: true }).click();
    for (const [field, value] of Object.entries({
      "Nome do endereço": "Casa demonstração", CEP: "01310-100", Rua: "Rua Fictícia", Número: "200", Bairro: "Centro", Cidade: "São Paulo",
    })) await page.getByLabel(field, { exact: true }).fill(value);
    await page.getByLabel("Estado").selectOption("SP");
    await page.getByRole("button", { name: "Salvar endereço" }).click();
    await expect(page.getByText("Casa demonstração", { exact: true })).toBeVisible();
    await page.goto(base);
    const favorite = page.getByRole("button", { name: "Favorito: Combo Demonstração" });
    await favorite.click();
    await expect(favorite).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Só favoritos" }).click();
    await expect(page.getByRole("heading", { name: "Suco Demonstração" })).toHaveCount(0);
    await page.goto(`/cardapio/${otherSlug}/conta`);
    await expect(page).toHaveURL(`/cardapio/${otherSlug}/conta/acesso`);
    await page.goto(base + "/conta");
    await expect(page.getByRole("link", { name: "Combo Demonstração" })).toBeVisible();
    const tracked = await page.goto(`/pedido/${orderId}`);
    expect(tracked?.status()).toBe(200);
    const anonymous = await browser.newPage();
    expect((await anonymous.goto(`/pedido/${orderId}`))?.status()).toBe(404);

    await page.goto(base + "/conta");
    await page.getByRole("button", { name: "Repetir pedido" }).click();
    await expect(page).toHaveURL(`/checkout/${slug}`);
    await page.getByRole("button", { name: "Conferir itens e preços" }).click();
    await expect(page.getByLabel("Total do pedido")).toHaveText(/25,00/);

    await anonymous.goto(accessPath);
    await anonymous.getByLabel("E-mail", { exact: true }).fill(email);
    await anonymous.getByLabel("Senha", { exact: true }).fill(password);
    await anonymous.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(anonymous).toHaveURL(base + "/conta");
    await page.goto(accessPath + "?modo=recuperar");
    for (const [field, value] of Object.entries({ "E-mail": email, "Código de recuperação": code, "Nova senha": nextPassword })) {
      await page.getByLabel(field, { exact: true }).fill(value);
    }
    await page.getByRole("button", { name: "Redefinir senha" }).click();
    await expect(page.getByRole("heading", { name: "Guarde seu código de recuperação" })).toBeVisible();
    expect(await page.getByLabel("Código de recuperação").inputValue() === code).toBe(false);
    await anonymous.goto(base + "/conta");
    await expect(anonymous).toHaveURL(accessPath);
    await anonymous.goto(accessPath + "?modo=recuperar");
    for (const [field, value] of Object.entries({ "E-mail": email, "Código de recuperação": code, "Nova senha": password })) {
      await anonymous.getByLabel(field, { exact: true }).fill(value);
    }
    await anonymous.getByRole("button", { name: "Redefinir senha" }).click();
    await expect(anonymous.getByRole("alert").filter({ hasText: "Não foi possível recuperar" })).toContainText("Não foi possível recuperar");
    await anonymous.close();

    for (const [mode, width, height] of [["desktop", 1440, 1000], ["mobile", 390, 844]] as const) {
      await page.setViewportSize({ width, height });
      for (const [path, screen] of [[base, "cardapio"], [base + "/conta", "conta"], [`/checkout/${slug}`, "checkout"]]) {
        await page.goto(path);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        if (screen === "checkout") {
          await page.getByRole("button", { name: "Conferir itens e preços" }).click();
          await expect(page.getByLabel("Total do pedido")).toHaveText(/25,00/);
        }
        await capture(page, `consumidor-${screen}-${mode}`);
      }
    }
    await page.goto(base + "/conta");
    await page.getByText("Excluir minha conta", { exact: true }).click();
    await page.getByLabel("Senha atual").fill(nextPassword);
    await page.getByRole("checkbox", { name: "Confirmo que quero excluir esta conta." }).check();
    await page.getByRole("button", { name: "Excluir conta definitivamente" }).click();
    await expect(page).toHaveURL(base);
    expect((await page.goto(`/pedido/${orderId}`))?.status()).toBe(404);
    expect((await db.query("select id from consumers where id = $1", [consumer.id])).rowCount).toBe(0);
    expect((await db.query("select id from orders where id = $1", [orderId])).rowCount).toBe(1);
  } finally {
    await db.end();
  }
});
