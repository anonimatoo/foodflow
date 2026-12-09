import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { mayEditMenu, restaurantAccess } from "../src/lib/access";
import { authenticate, createRestaurant } from "../src/lib/accounts";
import { db } from "../src/lib/db";
import { memberships, products, users } from "../src/lib/schema";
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
    clientId: "fixture", clientSecret: "fixture",
    redirectUri: "https://example.test/api/mercado-pago/callback", encryptionKey: key,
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
