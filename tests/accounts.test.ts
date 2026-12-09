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
