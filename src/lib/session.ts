import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { sessions } from "./schema";

const sessionSeconds = 60 * 60 * 24 * 7;
const secure = process.env.NODE_ENV === "production";
const cookieName = secure ? "__Host-foodflow" : "foodflow";
const digest = (token: string) => createHash("sha256").update(token).digest("hex");

export async function startSession(userId: string) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + sessionSeconds * 1000);
  const jar = await cookies();
  const previous = jar.get(cookieName)?.value;
  await db().transaction(async (tx) => {
    if (previous) await tx.delete(sessions).where(eq(sessions.tokenHash, digest(previous)));
    await tx.insert(sessions).values({ tokenHash: digest(token), userId, expiresAt });
  });
  jar.set(cookieName, token, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: sessionSeconds });
}

export async function requireUser() {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) redirect("/entrar");

  const [session] = await db().select({ userId: sessions.userId }).from(sessions)
    .where(and(eq(sessions.tokenHash, digest(token)), gt(sessions.expiresAt, new Date())));
  if (!session) redirect("/entrar");
  return session.userId;
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token) await db().delete(sessions).where(eq(sessions.tokenHash, digest(token)));
  jar.set(cookieName, "", { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 0 });
}
