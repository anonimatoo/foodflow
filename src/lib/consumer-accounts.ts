import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { allowAuthAttempt } from "./accounts";
import { db } from "./db";
import { hashPassword, verifyPassword } from "./password";
import { consumers, consumerSessions } from "./schema";

const live = process.env.NODE_ENV === "production";
const cookieName = live ? "__Host-foodflow-consumer" : "foodflow-consumer";
const duration = 7 * 24 * 60 * 60;
const cookieOptions = { httpOnly: true, secure: live, sameSite: "lax", path: "/" } as const;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const newCode = () => randomBytes(32).toString("hex");

export const consumerScope = (tenantId: string, consumerId: string) =>
  and(eq(consumers.tenantId, tenantId), eq(consumers.id, consumerId));

async function newSession(tenantId: string, consumerId: string, expectedHash: string) {
  const jar = await cookies();
  const old = jar.get(cookieName)?.value;
  const token = newCode();
  const persisted = await db().transaction(async (tx) => {
    const [account] = await tx.select({ id: consumers.id }).from(consumers)
      .where(and(consumerScope(tenantId, consumerId), eq(consumers.passwordHash, expectedHash))).for("update");
    if (!account) return false;
    if (old) await tx.delete(consumerSessions).where(eq(consumerSessions.tokenHash, digest(old)));
    await tx.insert(consumerSessions).values({ tenantId, consumerId, tokenHash: digest(token), expiresAt: new Date(Date.now() + duration * 1000) });
    return true;
  });
  if (persisted) jar.set(cookieName, token, { ...cookieOptions, maxAge: duration });
  return persisted;
}

export async function currentConsumer(tenantId: string) {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return;
  const [profile] = await db().select({
    id: consumers.id, name: consumers.name, email: consumers.email, phone: consumers.phone, whatsappOptIn: consumers.whatsappOptIn,
  }).from(consumerSessions).innerJoin(consumers, and(eq(consumers.id, consumerSessions.consumerId), eq(consumers.tenantId, consumerSessions.tenantId)))
    .where(and(eq(consumerSessions.tenantId, tenantId), eq(consumerSessions.tokenHash, digest(token)), gt(consumerSessions.expiresAt, new Date())));
  return profile;
}

export function consumerAttempt(tenantId: string, email: string, purpose: "login" | "register" | "recover" | "delete") {
  return allowAuthAttempt("consumer:" + digest(JSON.stringify([tenantId, email, purpose])));
}

export async function createConsumer(tenantId: string, input: { email: string; name: string; phone: string; password: string }) {
  if (!await consumerAttempt(tenantId, input.email, "register")) return;
  const passwordHash = await hashPassword(input.password);
  const recoveryCode = newCode();
  const [account] = await db().insert(consumers).values({ tenantId, email: input.email, name: input.name, phone: input.phone || null,
    passwordHash, recoveryHash: digest(recoveryCode) }).onConflictDoNothing().returning({ id: consumers.id });
  if (!account) return;
  await newSession(tenantId, account.id, passwordHash);
  return recoveryCode;
}

export async function authenticateConsumer(tenantId: string, email: string, password: string) {
  if (!await consumerAttempt(tenantId, email, "login")) return false;
  const [account] = await db().select({ id: consumers.id, passwordHash: consumers.passwordHash }).from(consumers)
    .where(and(eq(consumers.tenantId, tenantId), eq(consumers.email, email)));
  if (!await verifyPassword(password, account?.passwordHash) || !account) return false;
  return newSession(tenantId, account.id, account.passwordHash);
}

export async function recoverConsumer(tenantId: string, email: string, code: string, password: string) {
  if (!await consumerAttempt(tenantId, email, "recover")) return;
  // The stored digest cannot be used as a recovery code.
  const recoveryCode = newCode();
  const passwordHash = await hashPassword(password);
  const id = await db().transaction(async (tx) => {
    const [account] = await tx.update(consumers).set({ passwordHash, recoveryHash: digest(recoveryCode) })
      .where(and(eq(consumers.tenantId, tenantId), eq(consumers.email, email), eq(consumers.recoveryHash, digest(code))))
      .returning({ id: consumers.id });
    if (!account) return;
    await tx.delete(consumerSessions).where(and(eq(consumerSessions.tenantId, tenantId), eq(consumerSessions.consumerId, account.id)));
    return account.id;
  });
  if (!id) return;
  await newSession(tenantId, id, passwordHash);
  return recoveryCode;
}

export async function endConsumerSession(tenantId: string) {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token) await db().delete(consumerSessions).where(and(eq(consumerSessions.tokenHash, digest(token)), eq(consumerSessions.tenantId, tenantId)));
  jar.set(cookieName, "", { ...cookieOptions, maxAge: 0 });
}
