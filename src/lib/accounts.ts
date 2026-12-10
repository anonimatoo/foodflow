import { eq, sql } from "drizzle-orm";
import { db } from "./db";
import { hashPassword, verifyPassword } from "./password";
import { loginLimits, memberships, tenants, users } from "./schema";
import type { registration, restaurantProfile } from "./validation";
import type { z } from "zod";

type Transaction = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];

async function createOwnedUnit(tx: Transaction, userId: string, input: z.output<typeof restaurantProfile>) {
  const [tenant] = await tx.insert(tenants).values({
    slug: input.slug, tradeName: input.tradeName, legalName: input.legalName, cnpj: input.cnpj,
  }).returning({ id: tenants.id });
  await tx.insert(memberships).values({ tenantId: tenant.id, userId, role: "owner" });
}

export async function createRestaurant(input: z.output<typeof registration>) {
  const passwordHash = await hashPassword(input.password);
  return db().transaction(async (tx) => {
    const [user] = await tx.insert(users).values({ email: input.email, passwordHash }).returning({ id: users.id });
    await createOwnedUnit(tx, user.id, input);
    return user.id;
  });
}

export function createRestaurantUnit(userId: string, input: z.output<typeof restaurantProfile>) {
  return db().transaction((tx) => createOwnedUnit(tx, userId, input));
}

export async function createTeamAccount(email: string, password: string) {
  const passwordHash = await hashPassword(password);
  const [user] = await db().insert(users).values({ email, passwordHash })
    .onConflictDoNothing({ target: users.email }).returning({ id: users.id });
  return user?.id;
}

export async function allowAuthAttempt(key: string) {
  const deadline = sql`now() + interval '15 minutes'`;
  const [limit] = await db().insert(loginLimits)
    .values({ key, attempts: 1, resetAt: deadline })
    .onConflictDoUpdate({
      target: loginLimits.key,
      set: {
        attempts: sql`case when ${loginLimits.resetAt} <= now() then 1 else least(${loginLimits.attempts} + 1, 11) end`,
        resetAt: sql`case when ${loginLimits.resetAt} <= now() then ${deadline} else ${loginLimits.resetAt} end`,
      },
    }).returning({ attempts: loginLimits.attempts });

  return limit.attempts <= 10;
}

export async function authenticate(email: string, password: string) {
  if (!await allowAuthAttempt(email)) return;
  const [user] = await db().select().from(users).where(eq(users.email, email));
  if (await verifyPassword(password, user?.passwordHash)) return user?.id;
}
