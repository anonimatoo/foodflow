import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { mayEditMenu, restaurantAccess } from "../src/lib/access";
import { authenticate, createRestaurant } from "../src/lib/accounts";
import { db } from "../src/lib/db";
import { financialAudit, memberships, products, users } from "../src/lib/schema";
import { listProducts } from "../src/lib/menu";
import { testPostgres } from "./postgres";

let pg: Awaited<ReturnType<typeof testPostgres>>;
const initialUrl = process.env.DATABASE_URL;
const restaurant = {
  tradeName: "Bistrô A", legalName: "Bistrô A Ltda", cnpj: "11222333000181",
  email: "a@example.test", password: "senha-local-de-teste", slug: "bistro-a",
};

beforeAll(async () => {
  pg = await testPostgres();
  process.env.DATABASE_URL = pg.url;
}, 30_000);

afterAll(async () => {
  if (!pg) return;
  try {
    await db().$client.end();
  } finally {
    if (initialUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = initialUrl;
    await pg.stop();
  }
});

it("cadastra proprietário, autentica e aplica a associação por restaurante", async () => {
  const owner = await createRestaurant(restaurant);
  const other = await createRestaurant({ ...restaurant, email: "b@example.test", slug: "bistro-b" });
  expect(await authenticate(restaurant.email, restaurant.password)).toBe(owner);
  expect(await authenticate(restaurant.email, "senha-errada-teste")).toBeUndefined();

  const access = await restaurantAccess(owner, restaurant.slug);
  expect(access?.role).toBe("owner");
  expect(await restaurantAccess(other, restaurant.slug)).toBeUndefined();

  await db().insert(products).values({
    tenantId: access!.tenant.id, name: "Produto A", description: "", priceCents: 990,
  });
  const otherAccess = await restaurantAccess(other, "bistro-b");
  expect(await listProducts(otherAccess!.tenant.id)).toEqual([]);

  await db().update(memberships).set({ role: "kitchen" }).where(eq(memberships.userId, owner));
  expect(mayEditMenu((await restaurantAccess(owner, restaurant.slug))!.role)).toBe(false);

  await expect(createRestaurant({ ...restaurant, email: "rollback@example.test" })).rejects.toThrow();
  expect(await db().select().from(users).where(eq(users.email, "rollback@example.test"))).toEqual([]);
});

it("limita tentativas de autenticação", async () => {
  const limited = { ...restaurant, email: "limite@example.test", slug: "bistro-limite" };
  await createRestaurant(limited);
  for (let attempt = 0; attempt < 10; attempt++) {
    expect(await authenticate(limited.email, "senha-errada-teste")).toBeUndefined();
  }
  expect(await authenticate(limited.email, limited.password)).toBeUndefined();
});

it("calcula valores com preços do banco e rejeita produtos de outro restaurante", async () => {
  const { quoteCart } = await import("../src/lib/checkout");
  const owner = await createRestaurant({ ...restaurant, slug: "bistro-quote", email: "quote@example.test" });
  const access = await restaurantAccess(owner, "bistro-quote");
  const [product] = await db().insert(products).values({
    tenantId: access!.tenant.id, name: "Prato do dia", description: "", priceCents: 1599,
  }).returning();
  const foreignOwner = await createRestaurant({ ...restaurant, slug: "bistro-foreign", email: "foreign@example.test" });
  const foreign = await restaurantAccess(foreignOwner, "bistro-foreign");
  const item = { productId: product.id, quantity: 3, price: 1 };

  expect(await quoteCart(product.tenantId, [item])).toMatchObject({
    subtotal: 4797,
    lines: [{ price: 1599, quantity: 3 }],
  });
  expect(await quoteCart(foreign!.tenant.id, [item])).toHaveProperty("error");
  expect(await quoteCart(product.tenantId, [item, item])).toHaveProperty("error");
  expect(await quoteCart(product.tenantId, [{ ...item, quantity: 21 }])).toHaveProperty("error");
});

it("aloca números concorrentes, grava valores históricos e reaproveita a mesma solicitação", async () => {
  const { randomUUID } = await import("node:crypto");
  const { createUnpaidOrder } = await import("../src/lib/orders");
  const { orderItems, orders } = await import("../src/lib/schema");
  const owner = await createRestaurant({ ...restaurant, slug: "bistro-orders", email: "orders@example.test" });
  const access = await restaurantAccess(owner, "bistro-orders");
  const tenantId = access!.tenant.id;
  const [product] = await db().insert(products).values({
    tenantId, name: "Prato do dia", description: "", priceCents: 1599,
  }).returning();
  const request = { key: randomUUID(), items: [{ productId: product.id, quantity: 2 }], expectedSubtotalCents: 3198 };
  const retry = await Promise.all(Array.from({ length: 4 }, () => createUnpaidOrder(tenantId, request)));
  expect(retry.map((result) => result.order?.number)).toEqual([1, 1, 1, 1]);
  expect(new Set(retry.map((result) => result.order?.id)).size).toBe(1);
  expect(await createUnpaidOrder(tenantId, { ...request, expectedSubtotalCents: 1 })).toEqual({ error: "idempotency_conflict" });
  expect(await createUnpaidOrder(tenantId, { ...request, key: randomUUID(), expectedSubtotalCents: 1 })).toEqual({ error: "price_changed" });

  const results = await Promise.all(Array.from({ length: 8 }, () =>
    createUnpaidOrder(tenantId, { ...request, key: randomUUID() })));
  expect(results.map((result) => result.order?.number).sort((a, b) => Number(a) - Number(b))).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
  expect(await db().select().from(orders).where(eq(orders.tenantId, tenantId))).toHaveLength(9);

  await db().update(products).set({ priceCents: 2000 }).where(eq(products.id, product.id));
  const [saved] = await db().select().from(orderItems).where(eq(orderItems.orderId, retry[0].order!.id));
  expect(saved).toMatchObject({ unitPriceCents: 1599, quantity: 2 });
  expect(retry[0].order).toMatchObject({ financialStatus: "awaiting_payment", operationalStatus: "awaiting_payment" });
});

it("vincula o estado OAuth ao proprietário, consome uma vez e rejeita credenciais de produção", async () => {
  const { createDecipheriv, randomBytes } = await import("node:crypto");
  const { MercadoPagoConfig, OAuth } = await import("mercadopago");
  const { beginOAuth, claimOAuthState, getSandboxConnection, removeSandboxConnection, saveSellerConnection } =
    await import("../src/lib/mercado-pago/oauth");
  const { paymentIntegrations } = await import("../src/lib/schema");
  const slug = "bistro-oauth";
  const owner = await createRestaurant({ ...restaurant, slug, email: "oauth@example.test" });
  const outsider = await createRestaurant({ ...restaurant, slug: "outro-oauth", email: "outro-oauth@example.test" });
  const tenantId = (await restaurantAccess(owner, slug))!.tenant.id;
  const key = randomBytes(32);
  const accessToken = "TEST-local-fixture";
  const redirect = await beginOAuth(tenantId, owner, {
    client: new OAuth(new MercadoPagoConfig({ accessToken })),
    clientId: "fixture",
    redirectUri: "https://example.test/api/mercado-pago/callback",
  });
  const url = new URL(redirect);
  const state = url.searchParams.get("state")!;
  expect(url.origin).toBe("https://auth.mercadopago.com");
  expect(await claimOAuthState(outsider, state)).toBeUndefined();
  const claim = await claimOAuthState(owner, state);
  expect(claim?.tenantId).toBe(tenantId);
  expect(await claimOAuthState(owner, state)).toBeUndefined();

  const response = {
    access_token: accessToken, refresh_token: "local-refresh-fixture", user_id: 65432,
    expires_in: 86400, token_type: "bearer",
  };
  expect(await saveSellerConnection(claim!, key, { ...response, live_mode: true })).toBe(false);
  expect(await saveSellerConnection(claim!, key, { ...response, live_mode: false })).toBe(true);
  expect(await saveSellerConnection(claim!, key, { ...response, live_mode: false })).toBe(false);
  expect(await getSandboxConnection(tenantId)).toBeDefined();

  const [row] = await db().select().from(paymentIntegrations).where(eq(paymentIntegrations.tenantId, tenantId));
  const [, iv, tag, ciphertext] = row.encryptedTokens.split(".").map((part) => Buffer.from(part, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(Buffer.from(`foodflow:mercado-pago:sandbox:${tenantId}`));
  decipher.setAuthTag(tag);
  expect(JSON.parse(Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8")))
    .toEqual({ accessToken, refreshToken: response.refresh_token });

  await removeSandboxConnection(tenantId);
  expect(await getSandboxConnection(tenantId)).toBeUndefined();
});

it("separa rascunhos e categorias entre restaurantes e revalida estoque e promoção no checkout", async () => {
  const { createCategory, duplicateProduct, listCategories, saveProduct } = await import("../src/lib/catalog");
  const { quoteCart } = await import("../src/lib/checkout");
  const first = await createRestaurant({ ...restaurant, slug: "bistro-catalog", email: "catalog@example.test" });
  const second = await createRestaurant({ ...restaurant, slug: "bistro-neighbor", email: "neighbor@example.test" });
  const own = (await restaurantAccess(first, "bistro-catalog"))!.tenant.id;
  const neighbor = (await restaurantAccess(second, "bistro-neighbor"))!.tenant.id;
  expect(await createCategory(own, "Pizzas", null, 10)).toBe(true);
  expect(await createCategory(own, "Pizzas", null, 20)).toBe(false);
  const [category] = await listCategories(own);
  expect(await createCategory(neighbor, "Tradicionais", category.id, 0)).toBe(false);
  const base = { name: "Pizza", description: "", priceCents: 3000, stock: 2, categoryId: category.id };
  expect(await saveProduct(neighbor, base)).toBe(false);
  expect(await saveProduct(own, {
    ...base, promotionalPriceCents: 2200, promoStartsAt: new Date(Date.now() - 60_000), promoEndsAt: new Date(Date.now() + 60_000),
  })).toBe(true);
  const [pizza] = await listProducts(own, true);
  expect(await duplicateProduct(neighbor, pizza.id)).toBe(false);
  expect(await duplicateProduct(own, pizza.id)).toBe(true);
  expect(await listProducts(own)).toHaveLength(2);
  expect(await listProducts(own, true)).toHaveLength(1);
  expect(await quoteCart(own, [{ productId: pizza.id, quantity: 2 }])).toMatchObject({ subtotal: 4400, discount: 1600 });
  expect(await quoteCart(own, [{ productId: pizza.id, quantity: 3 }])).toHaveProperty("error");
});

it("confirma somente evidência válida, protege valores, desconta estoque uma vez e libera a cozinha do tenant correto", async () => {
  const { randomUUID } = await import("node:crypto");
  const { createUnpaidOrder } = await import("../src/lib/orders");
  const { applyPaymentEvidence } = await import("../src/lib/mercado-pago/payments");
  const { listFinancialReview } = await import("../src/lib/financial-guard");
  const { pairPrintDevice, findPrintDevice, claimPrintJob, finishPrintJob, queueReprint } = await import("../src/lib/print-queue");
  const { kitchenTicket } = await import("../src/lib/print-tickets");
  const { advanceKitchenOrder, kitchenOrders } = await import("../src/lib/kitchen");
  const { saveRecipeLine } = await import("../src/lib/ingredient-stock");
  const { ingredients, orderIngredientUsage, orderItems, orders, printJobs, tenantSettings } = await import("../src/lib/schema");
  const owner = await createRestaurant({ ...restaurant, slug: "bistro-financeiro", email: "fin@example.test" });
  const tenant = (await restaurantAccess(owner, "bistro-financeiro"))!.tenant.id;
  const token = await pairPrintDevice(tenant, { name: "Térmica", sector: "Cozinha", width: 58, automatic: true });
  const device = (await findPrintDevice(`Bearer ${token}`))!;
  expect(device.tokenHash).not.toBe(token);
  expect(await findPrintDevice("Bearer invalid")).toBeUndefined();
  const [product] = await db().insert(products).values({
    tenantId: tenant, name: "Hambúrguer", description: "Pão e queijo", priceCents: 2200, stock: 2,
  }).returning();
  await db().insert(tenantSettings).values({ tenantId: tenant, preparationMinutes: 25, deliveryFeeCents: 500 });
  const [flour] = await db().insert(ingredients).values({ tenantId: tenant, name: "Farinha", unit: "g", balance: 1000 }).returning();
  const [oil] = await db().insert(ingredients).values({ tenantId: tenant, name: "Óleo", unit: "ml", balance: 0 }).returning();
  expect(await saveRecipeLine(tenant, { productId: product.id, ingredientId: flour.id, portions: 3, quantity: 1000 })).toBe(true);
  expect(await saveRecipeLine(tenant, { productId: product.id, ingredientId: oil.id, portions: 3, quantity: 300 })).toBe(true);
  const input = {
    key: randomUUID(), items: [{ productId: product.id, quantity: 2, notes: "Sem molho" }],
    expectedSubtotalCents: 4400, expectedTotalCents: 4900,
    guest: { customerName: "Cliente Teste", email: "cliente@example.test", phone: "11999999999",
      modality: "delivery", address: "Rua de Teste, 123", terms: "on" },
  };
  const { order } = await createUnpaidOrder(tenant, input, "65432");
  expect(order).toMatchObject({ totalCents: 4900, financialStatus: "awaiting_payment" });
  expect(await createUnpaidOrder(tenant, { ...input, key: randomUUID() }, "65432")).toEqual({ error: "invalid_cart" });
  expect(await kitchenOrders(tenant, "owner")).toEqual([]);
  expect(await claimPrintJob(device)).toBeUndefined();
  expect(await db().select().from(orderIngredientUsage).where(eq(orderIngredientUsage.orderId, order!.id)))
    .toEqual(expect.arrayContaining([expect.objectContaining({ ingredientId: flour.id, quantity: 667, consumedAt: null })]));
  await saveRecipeLine(tenant, { productId: product.id, ingredientId: flour.id, portions: 3, quantity: 30 });
  expect(await kitchenTicket(tenant, order!.id, "kitchen")).toBeUndefined();
  expect(await listFinancialReview(tenant)).toEqual([]);
  await expect(db().update(orders).set({ totalCents: 123 }).where(eq(orders.id, order!.id))).rejects.toThrow();
  const [item] = await db().select().from(orderItems).where(eq(orderItems.orderId, order!.id));
  await expect(db().update(orderItems).set({ notes: "alterada" }).where(eq(orderItems.id, item.id))).rejects.toThrow();
  expect(item).toMatchObject({ notes: "Sem molho", description: "Pão e queijo" });

  const evidence = { id: 8976, collector_id: 65432, external_reference: order!.id, payment_method_id: "pix",
    currency_id: "BRL", live_mode: false, transaction_amount: 49, date_last_updated: new Date().toISOString(),
    date_approved: new Date().toISOString(), status: "approved" };
  expect(await applyPaymentEvidence(order!.id, { ...evidence, live_mode: true })).toBe(false);
  expect(await applyPaymentEvidence(order!.id, { ...evidence, transaction_amount: 48 })).toBe(false);
  expect(await applyPaymentEvidence(order!.id, { ...evidence, collector_id: 65433 })).toBe(false);
  expect(await applyPaymentEvidence(order!.id, evidence, "8977")).toBe(false);
  expect(await applyPaymentEvidence(order!.id, evidence)).toBe(true);
  expect(await kitchenOrders(tenant, "owner")).toEqual([]);
  expect((await db().select().from(ingredients).where(eq(ingredients.id, flour.id)))[0].balance).toBe(1000);
  expect(await listFinancialReview(tenant)).toMatchObject([{ shortages: [{ ingredient: "Óleo", available: 0, required: 200 }] }]);
  await db().update(ingredients).set({ balance: 200 }).where(eq(ingredients.id, oil.id));
  expect(await Promise.all([applyPaymentEvidence(order!.id, evidence), applyPaymentEvidence(order!.id, evidence)]))
    .toEqual([true, true]);
  const [inventory] = await db().select({ stock: products.stock }).from(products).where(eq(products.id, product.id));
  expect(inventory.stock).toBe(0);
  expect((await db().select().from(ingredients).where(eq(ingredients.id, flour.id)))[0].balance).toBe(333);
  expect((await db().select().from(ingredients).where(eq(ingredients.id, oil.id)))[0].balance).toBe(0);
  expect(await kitchenOrders(tenant, "owner")).toMatchObject([{ id: order!.id, state: "confirmed", items: [{ notes: "Sem molho" }] }]);
  expect(await kitchenOrders(randomUUID(), "owner")).toEqual([]);
  const claims = (await Promise.all([claimPrintJob(device), claimPrintJob(device)])).filter((job) => job !== undefined);
  expect(claims).toHaveLength(1);
  const job = claims[0]!;
  expect(job.ticket.items[0].name).toBe("Hambúrguer");
  expect(await finishPrintJob(device, job.id, randomUUID(), "sent")).toBe(false);
  expect(await finishPrintJob(device, job.id, job.lease, "sent")).toBe(true);
  expect(await finishPrintJob(device, job.id, job.lease, "sent")).toBe(false);
  expect(await claimPrintJob(device)).toBeUndefined();
  const key = randomUUID();
  expect(await queueReprint(randomUUID(), order!.id, device.id, owner, key)).toBe(false);
  expect(await queueReprint(tenant, order!.id, device.id, owner, key)).toBe(true);
  expect(await queueReprint(tenant, order!.id, device.id, owner, key)).toBe(true);
  const retry = (await claimPrintJob(device))!;
  expect(await finishPrintJob(device, retry.id, retry.lease, "offline")).toBe(true);
  expect(await claimPrintJob(device)).toBeUndefined();
  await db().update(printJobs).set({ availableAt: new Date(0) }).where(eq(printJobs.id, retry.id));
  const next = (await claimPrintJob(device))!;
  await db().update(printJobs).set({ leaseUntil: new Date(0) }).where(eq(printJobs.id, next.id));
  expect(await claimPrintJob(device)).toBeUndefined();
  expect(await finishPrintJob(device, next.id, next.lease, "sent")).toBe(false);
  const history = await db().select({ status: printJobs.status }).from(printJobs).where(eq(printJobs.tenantId, tenant));
  expect(history.map(({ status }) => status).sort()).toEqual(["sent", "uncertain"]);
  expect(await kitchenTicket(randomUUID(), order!.id, "kitchen")).toBeUndefined();
  expect(await kitchenTicket(tenant, order!.id, "cashier")).toBeUndefined();
  expect(await kitchenTicket(tenant, order!.id, "driver")).toBeUndefined();
  expect(await kitchenTicket(tenant, order!.id, "kitchen")).toMatchObject({
    modality: "delivery", address: null, items: [{ name: "Hambúrguer", notes: "Sem molho" }],
  });
  expect(await advanceKitchenOrder(randomUUID(), order!.id, "confirmed", "owner")).toBe(false);
  expect(await advanceKitchenOrder(tenant, order!.id, "confirmed", "driver")).toBe(false);
  expect(await advanceKitchenOrder(tenant, order!.id, "confirmed", "kitchen")).toBe(true);
  expect(await advanceKitchenOrder(tenant, order!.id, "confirmed", "kitchen")).toBe(false);
  expect(await listFinancialReview(tenant)).toEqual([]);
  await db().update(orders).set({ operationalStatus: "awaiting_payment" }).where(eq(orders.id, order!.id));
  expect(await listFinancialReview(tenant)).toMatchObject([{ number: order!.number, providerPaymentId: "8976",
    reasons: ["Pagamento aprovado no FoodFlow e pedido ainda aguardando liberação."],
  }]);
  expect(await listFinancialReview(randomUUID())).toEqual([]);
  const later = (ms: number) => new Date(Date.parse(evidence.date_last_updated) + ms).toISOString();
  const partialRefund = { ...evidence, transaction_amount_refunded: 10, date_last_updated: later(5000) };
  const financialState = async () => (await db().select({ financial: orders.financialStatus, operational: orders.operationalStatus })
    .from(orders).where(eq(orders.id, order!.id)))[0];
  expect(await applyPaymentEvidence(order!.id, { ...partialRefund, transaction_amount_refunded: 50 })).toBe(false);
  expect(await applyPaymentEvidence(order!.id, partialRefund)).toBe(true);
  expect(await applyPaymentEvidence(order!.id, partialRefund)).toBe(true);
  expect(await financialState()).toEqual({ financial: "partially_refunded", operational: "awaiting_payment" });
  expect(await applyPaymentEvidence(order!.id, { ...evidence, date_last_updated: later(6000) })).toBe(true);
  expect(await financialState()).toEqual({ financial: "partially_refunded", operational: "awaiting_payment" });
  const refund = { ...partialRefund, transaction_amount_refunded: 49, date_last_updated: later(7000) };
  expect(await applyPaymentEvidence(order!.id, refund)).toBe(true);
  expect(await applyPaymentEvidence(order!.id, { ...partialRefund, date_last_updated: later(8000) })).toBe(true);
  expect(await financialState()).toEqual({ financial: "refunded", operational: "awaiting_payment" });
  expect((await db().select().from(ingredients).where(eq(ingredients.id, flour.id)))[0].balance).toBe(333);
});

it("mantém o orçamento de mensagens fechado por padrão e reserva limite sem duplicar eventos", async () => {
  const { reserveMessageBudget, resolveMessageReservation, setMessageBudget, messageBudgetSummary } =
    await import("../src/lib/message-budget");
  const owner = await createRestaurant({ ...restaurant, slug: "bistro-orcamento", email: "orcamento@example.test" });
  const id = (await restaurantAccess(owner, "bistro-orcamento"))!.tenant.id;
  expect(await reserveMessageBudget(id, "pedido:1", 10)).toBe("disabled");
  await setMessageBudget(id, 100_000, true);
  const responses = await Promise.all(Array.from({ length: 5 }, (_, i) => reserveMessageBudget(id, `pedido:${i}`, 50_000)));
  expect(responses.filter((response) => response === "reserved")).toHaveLength(2);
  const index = responses.indexOf("reserved");
  expect(await reserveMessageBudget(id, `pedido:${index}`, 50_000)).toBe("duplicate");
  expect(await resolveMessageReservation(id, `pedido:${index}`, false)).toBe(true);
  expect(await resolveMessageReservation(id, `pedido:${index}`, true)).toBe(false);
  expect(await messageBudgetSummary(id)).toMatchObject({ reservedMicros: 50_000, consumedMicros: 0 });
});

it("renova uma única vez sob concorrência e preserva vendedor e token rotacionado", async () => {
  const { randomBytes } = await import("node:crypto");
  const { decryptSellerTokens, encryptSellerTokens } = await import("../src/lib/mercado-pago/encryption");
  const { sandboxSellerConnection } = await import("../src/lib/mercado-pago/oauth");
  const { paymentIntegrations } = await import("../src/lib/schema");
  const owner = await createRestaurant({ ...restaurant, slug: "bistro-renovacao", email: "renovacao@example.test" });
  const tenantId = (await restaurantAccess(owner, "bistro-renovacao"))!.tenant.id;
  const encryptionKey = randomBytes(32);
  await db().insert(paymentIntegrations).values({
    tenantId, environment: "sandbox", providerSellerId: "65432", expiresAt: new Date(Date.now() - 1000),
    encryptedTokens: encryptSellerTokens(encryptionKey, tenantId, { accessToken: "TEST-local-old", refreshToken: "fixture-old" }),
  });
  let refreshCalls = 0;
  const settings = { encryptionKey, clientId: "fixture", clientSecret: "fixture", client: {
    refresh: async ({ body }: { body: { refresh_token?: string } }) => {
      refreshCalls++;
      expect(body.refresh_token).toBe("fixture-old");
      return { access_token: "TEST-local-new", refresh_token: "fixture-new", live_mode: false, token_type: "bearer",
        user_id: 65432, expires_in: 3600, api_response: { status: 200, headers: {} } };
    },
  } };
  const [one, two] = await Promise.all([sandboxSellerConnection(tenantId, settings), sandboxSellerConnection(tenantId, settings)]);
  expect(refreshCalls).toBe(1);
  expect(one?.encryptedTokens).toEqual(two?.encryptedTokens);
  expect(decryptSellerTokens(encryptionKey, tenantId, one!.encryptedTokens))
    .toEqual({ accessToken: "TEST-local-new", refreshToken: "fixture-new" });
});

it("reserva o único uso de cupom sem vender acima do limite em pedidos concorrentes", async () => {
  const { randomUUID } = await import("node:crypto");
  const { checkoutCoupons, tenantSettings, couponRedemptions } = await import("../src/lib/schema");
  const { createUnpaidOrder } = await import("../src/lib/orders");
  const { quoteCoupon } = await import("../src/lib/coupons");
  const owner = await createRestaurant({ ...restaurant, slug: "bistro-cupom", email: "cupom@example.test" });
  const tenantId = (await restaurantAccess(owner, "bistro-cupom"))!.tenant.id;
  const [product] = await db().insert(products).values({
    tenantId, name: "Pizza", description: "", priceCents: 5000,
  }).returning();
  await db().insert(tenantSettings).values({ tenantId, preparationMinutes: 30 });
  const [coupon] = await db().insert(checkoutCoupons).values({ tenantId, code: "FOOD10", kind: "percent", amount: 1000, maxUses: 1 }).returning();
  expect(await quoteCoupon(randomUUID(), "FOOD10", 5000)).toBeNull();
  expect(await quoteCoupon(tenantId, "food10", 5000)).toMatchObject({ discountCents: 500 });
  const request = () => createUnpaidOrder(tenantId, {
    key: randomUUID(), items: [{ productId: product.id, quantity: 1 }], expectedSubtotalCents: 5000, expectedTotalCents: 4500,
    coupon: "FOOD10", method: "pix", guest: { customerName: "Pessoa Teste", email: "comprador@example.test",
      phone: "11999999999", modality: "pickup", address: "", terms: "on" },
  }, "65432");
  const results = await Promise.all([request(), request()]);
  expect(results.filter((item) => item.order)).toHaveLength(1);
  expect(results.find((item) => item.order)?.order).toMatchObject({ totalCents: 4500, discountCents: 500 });
  expect(results.find((item) => item.error)?.error).toBe("coupon_unavailable");
  expect(await db().select().from(couponRedemptions).where(eq(couponRedemptions.couponId, coupon.id))).toHaveLength(1);
});

it("aplica limite diário atômico mesmo quando todas as mensagens têm estimativa zero", async () => {
  const { setMessageBudget, reserveMessageBudget, messageBudgetSummary } = await import("../src/lib/message-budget");
  const owner = await createRestaurant({ ...restaurant, slug: "bistro-limite-diario", email: "limite-diario@example.test" });
  const tenantId = (await restaurantAccess(owner, "bistro-limite-diario"))!.tenant.id;
  await setMessageBudget(tenantId, 0, false, 1);
  const reservations = await Promise.all([reserveMessageBudget(tenantId, "teste-a", 0), reserveMessageBudget(tenantId, "teste-b", 0)]);
  expect(reservations).toEqual(expect.arrayContaining(["reserved", "daily_limit"]));
  expect(await messageBudgetSummary(tenantId)).toMatchObject({ dailyCount: 1, dailyLimit: 1 });
});

it("agrega MRR anual e custos lançados sem usar o preço atual do catálogo", async () => {
  const { platformReport } = await import("../src/lib/platform-report");
  const { billingAccounts, platformOperatingCosts } = await import("../src/lib/schema");
  const userId = await createRestaurant({ ...restaurant, slug: "bistro-finance", email: "finance@example.test" });
  const tenantId = (await restaurantAccess(userId, "bistro-finance"))!.tenant.id;
  const before = await platformReport();
  await db().insert(billingAccounts).values({ tenantId, planKey: "start", state: "active", monthlySnapshotCents: 1990,
    recurringSnapshotCents: 12000, cycleMonths: 12 });
  await db().insert(platformOperatingCosts).values({ actorId: userId, amountCents: 300, description: "Custo de teste" });
  const report = await platformReport();
  expect(report.active - before.active).toBe(1);
  expect(report.mrrCents - before.mrrCents).toBe(1000);
  expect(report.operatingMonthCents - before.operatingMonthCents).toBe(300);
});

it("gerencia a equipe por restaurante sem remover proprietários e sem duplicar auditoria", async () => {
  const { updateRestaurantTeam } = await import("../src/lib/restaurant-team");
  const first = { ...restaurant, slug: "equipe-a", email: "equipe-a@example.test" };
  const second = { ...restaurant, slug: "equipe-b", email: "equipe-b@example.test" };
  const owner = await createRestaurant(first);
  const other = await createRestaurant(second);
  const assign = { operation: "save", userId: other, role: "kitchen" } as const;
  expect(await updateRestaurantTeam(other, first.slug, assign)).toBe("forbidden");
  const outcomes = await Promise.all([updateRestaurantTeam(owner, first.slug, assign), updateRestaurantTeam(owner, first.slug, assign)]);
  expect(outcomes.sort()).toEqual(["saved", "unchanged"]);
  expect((await restaurantAccess(other, first.slug))?.role).toBe("kitchen");
  expect((await restaurantAccess(other, second.slug))?.role).toBe("owner");
  expect(await updateRestaurantTeam(owner, first.slug, { ...assign, userId: owner })).toBe("unavailable");
  expect(await updateRestaurantTeam(owner, first.slug, { operation: "remove", userId: owner })).toBe("unavailable");
  expect(await updateRestaurantTeam(owner, first.slug, { operation: "remove", userId: other })).toBe("saved");
  expect(await restaurantAccess(other, first.slug)).toBeUndefined();
  expect((await restaurantAccess(other, second.slug))?.role).toBe("owner");
  const history = await db().select({ action: financialAudit.action }).from(financialAudit).where(eq(financialAudit.actorId, owner));
  expect(history.map(({ action }) => action).sort()).toEqual(["access.team_removed", "access.team_role.kitchen"]);
});

it("isola fichas e movimentos e impede consumo concorrente acima do saldo", async () => {
  const { randomUUID } = await import("node:crypto");
  const { moveIngredient, saveRecipeLine } = await import("../src/lib/ingredient-stock");
  const { ingredients, ingredientMovements } = await import("../src/lib/schema");
  const first = { ...restaurant, slug: "estoque-a", email: "estoque-a@example.test" };
  const second = { ...restaurant, slug: "estoque-b", email: "estoque-b@example.test" };
  const owner = await createRestaurant(first);
  const outsider = await createRestaurant(second);
  const a = (await restaurantAccess(owner, first.slug))!.tenant.id;
  const b = (await restaurantAccess(outsider, second.slug))!.tenant.id;
  const [ingredient] = await db().insert(ingredients).values({ tenantId: a, name: "Café", unit: "g" }).returning();
  const [product] = await db().insert(products).values({ tenantId: a, name: "Bebida", description: "", priceCents: 1000 }).returning();
  const purchase = { requestId: randomUUID(), ingredientId: ingredient.id, quantity: 1000, kind: "purchase", costCents: 200 } as const;
  expect(await moveIngredient(b, outsider, purchase)).toBe("unavailable");
  expect(await moveIngredient(a, owner, purchase)).toBe("recorded");
  expect(await moveIngredient(a, owner, purchase)).toBe("duplicate");
  const consumption = () => moveIngredient(a, owner, { ...purchase, requestId: randomUUID(), quantity: 750, kind: "consumption", costCents: null });
  expect((await Promise.all([consumption(), consumption()])).sort()).toEqual(["balance", "recorded"]);
  const [updated] = await db().select().from(ingredients).where(eq(ingredients.id, ingredient.id));
  expect(updated.balance).toBe(250);
  expect(await db().select().from(ingredientMovements).where(eq(ingredientMovements.tenantId, a))).toHaveLength(2);
  const line = { productId: product.id, ingredientId: ingredient.id, portions: 2, quantity: 200 };
  expect(await saveRecipeLine(b, line)).toBe(false);
  expect(await saveRecipeLine(a, line)).toBe(true);
});

it("preserva a conciliação sandbox com as duas formas de novas cobranças desativadas", async () => {
  const { sandboxReconciliationConfigured, sandboxPixConfigured, sandboxCardConfigured } =
    await import("../src/lib/mercado-pago/payments");
  vi.stubEnv("MP_ENVIRONMENT", "sandbox");
  vi.stubEnv("MP_TEST_ACCESS_TOKEN", "TEST-local");
  vi.stubEnv("MP_CLIENT_ID", "123");
  vi.stubEnv("MP_CLIENT_SECRET", "fixture");
  vi.stubEnv("TOKEN_ENCRYPTION_KEY", "1".repeat(64));
  vi.stubEnv("TOKEN_ENCRYPTION_PREVIOUS_KEY", "");
  vi.stubEnv("MP_WEBHOOK_SECRET", "2".repeat(64));
  vi.stubEnv("APP_URL", "https://example.test");
  vi.stubEnv("MP_REDIRECT_URI", "https://example.test/api/mercado-pago/callback");
  vi.stubEnv("MP_WEBHOOK_URL", "https://example.test/api/mercado-pago/webhook");
  vi.stubEnv("MP_ENABLE_TEST_PIX", "false");
  vi.stubEnv("MP_ENABLE_TEST_CARD", "false");
  try {
    expect(sandboxReconciliationConfigured()).toBe(true);
    expect(sandboxPixConfigured()).toBe(false);
    expect(sandboxCardConfigured()).toBe(false);
    vi.stubEnv("MP_ENABLE_TEST_PIX", "true");
    expect(sandboxPixConfigured()).toBe(true);
    expect(sandboxCardConfigured()).toBe(false);
    vi.stubEnv("MP_ENVIRONMENT", "production");
    expect(sandboxReconciliationConfigured()).toBe(false);
    expect(sandboxPixConfigured()).toBe(false);
  } finally {
    vi.unstubAllEnvs();
  }
});

it("registra uploads simulados, rejeita foto de outro restaurante e protege fotos secundárias", async () => {
  const { moveCatalogEntry, saveProduct } = await import("../src/lib/catalog");
  const { deleteMenuAsset, listMenuAssets, uploadMenuAsset } = await import("../src/lib/media");
  const owner = await createRestaurant({ ...restaurant, slug: "galeria-teste", email: "galeria@example.test" });
  const outsider = await createRestaurant({ ...restaurant, slug: "galeria-vizinha", email: "galeria-vizinha@example.test" });
  const tenant = (await restaurantAccess(owner, "galeria-teste"))!.tenant.id;
  const neighbor = (await restaurantAccess(outsider, "galeria-vizinha"))!.tenant.id;
  const raw = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWnQAAAAASUVORK5CYII=", "base64");
  const photo = new File([raw], "foto.png", { type: "image/png" });
  vi.stubEnv("MEDIA_PROVIDER", "cloudinary");
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "fixture");
  vi.stubEnv("CLOUDINARY_API_KEY", "fixture");
  vi.stubEnv("CLOUDINARY_API_SECRET", "fixture");
  const provider = vi.fn<typeof fetch>().mockImplementation(async (_url, options) => {
    const body = options?.body as FormData;
    return Response.json({ public_id: body.get("public_id"), format: "webp", version: 1 });
  });
  vi.stubGlobal("fetch", provider);
  try {
    expect(await Promise.all([uploadMenuAsset(tenant, photo), uploadMenuAsset(tenant, photo)])).toEqual([expect.objectContaining({ id: expect.any(String) }), expect.objectContaining({ id: expect.any(String) })]);
    expect(await uploadMenuAsset(neighbor, photo)).toMatchObject({ id: expect.any(String) });
    const [first, second] = await listMenuAssets(tenant);
    const [foreign] = await listMenuAssets(neighbor);
    expect(first.thumbnailUrl).not.toBe(first.url);
    const product = { name: "Pão artesanal", description: "", priceCents: 1200 };
    expect(await saveProduct(tenant, product, undefined, [foreign.id])).toBe(false);
    expect(await saveProduct(tenant, product, undefined, [second.id, first.id])).toBe(true);
    const [saved] = await listProducts(tenant);
    expect(saved).toMatchObject({ imageUrl: second.url, photoUrls: [second.url, first.url] });
    expect(await deleteMenuAsset(tenant, first.id)).toBe(false);
    expect(await deleteMenuAsset(neighbor, second.id)).toBe(false);
    expect(await saveProduct(tenant, { ...product, name: "Bolo artesanal" })).toBe(true);
    expect(await moveCatalogEntry(neighbor, "produto", saved.id, -1)).toBe(false);
    expect(await moveCatalogEntry(tenant, "produto", saved.id, -1)).toBe(true);
    expect((await listProducts(tenant))[0].id).toBe(saved.id);
    expect(provider).toHaveBeenCalledTimes(3);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

it("registra importação idempotente e retira apenas rascunhos intactos do próprio restaurante", async () => {
  const { commitSmartCatalog, readSmartCatalog, withdrawSmartBatch } = await import("../src/lib/smart-import");
  const owner = await createRestaurant({ ...restaurant, slug: "importador", email: "importador@example.test" });
  const outsider = await createRestaurant({ ...restaurant, slug: "importador-vizinho", email: "importador-vizinho@example.test" });
  const tenant = (await restaurantAccess(owner, "importador"))!.tenant.id;
  const neighbor = (await restaurantAccess(outsider, "importador-vizinho"))!.tenant.id;
  const result = readSmartCatalog(JSON.stringify([
    { nome: "Salmão", preco: "R$ 1.234,56", categoria: "Pratos" },
    { nome: "Bebida", preco: 12.5 },
  ]), "json");
  if (!("values" in result)) throw new Error(result.error);
  const batch = await commitSmartCatalog(tenant, owner, "json", result.values, false);
  expect(batch).toMatchObject({ count: 2 });
  if (!("batchId" in batch) || !batch.batchId) throw new Error("Lote ausente.");
  expect(await commitSmartCatalog(tenant, owner, "xlsx", result.values, false)).toEqual({ duplicateBatch: true });
  const { listCategories } = await import("../src/lib/catalog");
  const rejected = await commitSmartCatalog(tenant, owner, "json", [
    { name: "SALMAO", priceCents: 100, description: "" }, { name: "Chá", priceCents: 200, description: "" },
  ], false);
  expect(rejected).toHaveProperty("error");
  await expect(commitSmartCatalog(tenant, owner, "json", [
    { name: "Falha induzida", priceCents: 100, description: "", category: "Categoria revertida", stock: -1 },
  ], false)).rejects.toThrow();
  expect((await listCategories(tenant)).map(({ name }) => name)).toEqual(["Pratos"]);
  expect((await listProducts(tenant)).map(({ name }) => name)).toEqual(["Salmão", "Bebida"]);
  expect(await withdrawSmartBatch(neighbor, batch.batchId)).toBeUndefined();
  const [beverage] = await listProducts(tenant);
  expect(beverage.name).toBe("Salmão");
  await db().update(products).set({ description: "Editado depois" }).where(eq(products.id, beverage.id));
  expect(await withdrawSmartBatch(tenant, batch.batchId)).toEqual({ withdrawn: 1, kept: 1 });
  expect(await listProducts(tenant)).toMatchObject([{ name: "Salmão", priceCents: 123456, description: "Editado depois" }]);
});

it("vincula o pedido à conta no mesmo estabelecimento e conserva o pedido privado após exclusão", async () => {
  const { createUnpaidOrder } = await import("../src/lib/orders");
  const { consumers, consumerOrders, orders, tenantSettings, tenants } = await import("../src/lib/schema");
  const { randomUUID } = await import("node:crypto");
  const [shop, other] = await db().insert(tenants).values([
    { slug: "contas-pedidos-integracao", tradeName: "Conta", legalName: "Conta", cnpj: "11222333000181" },
    { slug: "contas-pedidos-outra", tradeName: "Outra", legalName: "Outra", cnpj: "11222333000181" },
  ]).returning();
  const email = "pedido-consumidor@example.test";
  const [owner, stranger] = await db().insert(consumers).values([shop, other].map((tenant) => ({
    tenantId: tenant.id, email, name: "Pessoa Teste", passwordHash: "hash-fixture", recoveryHash: "recovery-fixture",
  }))).returning();
  const [product] = await db().insert(products).values({ tenantId: shop.id, name: "Lanche", description: "", priceCents: 2400 }).returning();
  await db().insert(tenantSettings).values({ tenantId: shop.id, preparationMinutes: 20 });
  const input = {
    key: randomUUID(), items: [{ productId: product.id, quantity: 1 }],
    expectedSubtotalCents: 2400, expectedTotalCents: 2400,
    guest: { customerName: "Pessoa Teste", email, phone: "11999999999", modality: "pickup", address: "", terms: "on" },
  };
  expect(await createUnpaidOrder(shop.id, input, "123", stranger.id)).toEqual({ error: "consumer_unavailable" });
  const result = await createUnpaidOrder(shop.id, input, "123", owner.id);
  expect(result.order?.consumerPrivate).toBe(true);
  expect(await createUnpaidOrder(shop.id, input, "123")).toEqual({ error: "idempotency_conflict" });
  expect((await db().select().from(consumerOrders).where(eq(consumerOrders.orderId, result.order!.id)))[0].consumerId).toBe(owner.id);
  await db().delete(consumers).where(eq(consumers.id, owner.id));
  expect(await db().select().from(consumerOrders).where(eq(consumerOrders.orderId, result.order!.id))).toEqual([]);
  expect((await db().select().from(orders).where(eq(orders.id, result.order!.id)))[0].consumerPrivate).toBe(true);
});
