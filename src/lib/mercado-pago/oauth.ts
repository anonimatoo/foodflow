import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { MercadoPagoConfig, OAuth } from "mercadopago";
import { z } from "zod";
import { db } from "../db";
import { financialAudit, memberships, paymentIntegrations, paymentOAuthStates } from "../schema";
import { decryptSellerTokenRing, encryptSellerTokens } from "./encryption";

export const callbackPath = "/api/mercado-pago/callback";

export function sandboxOAuthSettings() {
  const { MP_ENVIRONMENT, MP_TEST_ACCESS_TOKEN, MP_CLIENT_ID, MP_CLIENT_SECRET, MP_REDIRECT_URI, TOKEN_ENCRYPTION_KEY, TOKEN_ENCRYPTION_PREVIOUS_KEY, APP_URL } = process.env;
  if (TOKEN_ENCRYPTION_PREVIOUS_KEY && !/^[a-f0-9]{64}$/i.test(TOKEN_ENCRYPTION_PREVIOUS_KEY)) return;
  if (MP_ENVIRONMENT !== "sandbox" || !MP_TEST_ACCESS_TOKEN?.startsWith("TEST-") || !MP_CLIENT_ID ||
      !MP_CLIENT_SECRET || !MP_REDIRECT_URI || !APP_URL || !TOKEN_ENCRYPTION_KEY ||
      !/^[a-f0-9]{64}$/i.test(TOKEN_ENCRYPTION_KEY)) return;
  try {
    const app = new URL(APP_URL);
    if (app.protocol !== "https:" || app.username || app.password || app.pathname !== "/" || app.search || app.hash ||
      MP_REDIRECT_URI !== new URL(callbackPath, app).href) return;
  } catch {
    return;
  }
  return {
    client: new OAuth(new MercadoPagoConfig({ accessToken: MP_TEST_ACCESS_TOKEN, options: { timeout: 8000 } })),
    clientId: MP_CLIENT_ID,
    clientSecret: MP_CLIENT_SECRET,
    redirectUri: MP_REDIRECT_URI,
    encryptionKey: Buffer.from(TOKEN_ENCRYPTION_KEY, "hex"),
    previousKey: TOKEN_ENCRYPTION_PREVIOUS_KEY ? Buffer.from(TOKEN_ENCRYPTION_PREVIOUS_KEY, "hex") : undefined,
  };
}

const hashState = (state: string) => createHash("sha256").update(state).digest("hex");

export async function beginOAuth(tenantId: string, ownerId: string, settings: Pick<NonNullable<ReturnType<typeof sandboxOAuthSettings>>, "client" | "clientId" | "redirectUri">) {
  const state = randomBytes(32).toString("hex");
  const row = {
    stateHash: hashState(state), ownerId, tenantId,
    expiresAt: sql`now() + interval '10 minutes'`,
  };
  await db().insert(paymentOAuthStates).values(row).onConflictDoUpdate({
    target: paymentOAuthStates.tenantId,
    set: { ...row, consumedAt: null },
  });
  return settings.client.getAuthorizationURL({
    options: { client_id: settings.clientId, redirect_uri: settings.redirectUri, state },
  });
}

export async function claimOAuthState(ownerId: string, state: string) {
  if (!/^[0-9a-f]{64}$/.test(state)) return;
  const [authorization] = await db().update(paymentOAuthStates).set({ consumedAt: sql`now()` })
    .where(and(eq(paymentOAuthStates.stateHash, hashState(state)), eq(paymentOAuthStates.ownerId, ownerId),
      gt(paymentOAuthStates.expiresAt, sql`now()`), isNull(paymentOAuthStates.consumedAt)))
    .returning();
  return authorization;
}

const sandboxSeller = z.object({
  access_token: z.string().startsWith("TEST-"),
  public_key: z.string().optional(),
  refresh_token: z.string().min(1),
  user_id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  expires_in: z.number().int().positive().max(365 * 24 * 60 * 60),
  live_mode: z.literal(false),
  token_type: z.string().regex(/^bearer$/i),
});

export async function saveSellerConnection(
  authorization: typeof paymentOAuthStates.$inferSelect,
  key: Buffer,
  response: unknown,
) {
  const seller = sandboxSeller.safeParse(response);
  if (!seller.success) return false;
  const { tenantId, stateHash, ownerId } = authorization;
  const tokens = {
    accessToken: seller.data.access_token,
    refreshToken: seller.data.refresh_token,
  };
  const values = {
    providerSellerId: String(seller.data.user_id),
    publicKey: seller.data.public_key?.startsWith("TEST-") ? seller.data.public_key : null,
    encryptedTokens: encryptSellerTokens(key, tenantId, tokens),
    expiresAt: new Date(Date.now() + seller.data.expires_in * 1000),
    connectedAt: new Date(),
    refreshAttemptedAt: null,
  };

  return db().transaction(async (tx) => {
    const [owner] = await tx.select().from(memberships)
      .where(and(eq(memberships.tenantId, tenantId), eq(memberships.userId, ownerId), eq(memberships.role, "owner")))
      .for("share");
    if (!owner) return false;

    const [state] = await tx.delete(paymentOAuthStates)
      .where(and(eq(paymentOAuthStates.stateHash, stateHash), eq(paymentOAuthStates.tenantId, tenantId),
        eq(paymentOAuthStates.ownerId, ownerId), isNotNull(paymentOAuthStates.consumedAt), gt(paymentOAuthStates.expiresAt, sql`now()`)))
      .returning({ stateHash: paymentOAuthStates.stateHash });
    if (!state) return false;
    await tx.insert(paymentIntegrations).values({ ...values, tenantId, environment: "sandbox" })
      .onConflictDoUpdate({ target: [paymentIntegrations.tenantId, paymentIntegrations.environment], set: values });
    await tx.insert(financialAudit).values({ tenantId, actorId: ownerId, action: "oauth.test_connected" });
    return true;
  });
}

export async function getSandboxConnection(tenantId: string) {
  const [connection] = await db().select({ expiresAt: paymentIntegrations.expiresAt, sellerId: paymentIntegrations.providerSellerId, connectedAt: paymentIntegrations.connectedAt })
    .from(paymentIntegrations)
    .where(and(eq(paymentIntegrations.tenantId, tenantId), eq(paymentIntegrations.environment, "sandbox")));
  return connection;
}

export async function removeSandboxConnection(tenantId: string, actorId?: string) {
  await db().transaction(async (tx) => {
    await tx.delete(paymentOAuthStates).where(eq(paymentOAuthStates.tenantId, tenantId));
    const removed = await tx.delete(paymentIntegrations).where(
      and(eq(paymentIntegrations.tenantId, tenantId), eq(paymentIntegrations.environment, "sandbox"))).returning({ tenantId: paymentIntegrations.tenantId });
    if (removed.length) await tx.insert(financialAudit).values({ tenantId, actorId, action: "oauth.test_disconnected" });
  });
}

const tokenRefresh = z.object({ refreshToken: z.string().min(1) });
const refreshWindow = 10 * 60 * 1000;
const retryDelay = 2 * 60 * 1000;

type RefreshSettings = Pick<NonNullable<ReturnType<typeof sandboxOAuthSettings>>, "encryptionKey" | "clientId" | "clientSecret"> &
  { client: Pick<OAuth, "refresh">; previousKey?: Buffer };

export async function sandboxSellerConnection(tenantId: string, settings: RefreshSettings) {
  const scope = and(eq(paymentIntegrations.tenantId, tenantId), eq(paymentIntegrations.environment, "sandbox"));
  const [current] = await db().select().from(paymentIntegrations).where(scope);
  if (!current || current.expiresAt.getTime() - Date.now() > refreshWindow) return current;
  return db().transaction(async (tx) => {
    const [connection] = await tx.select().from(paymentIntegrations).where(scope).for("update");
    if (!connection) return;
    const now = Date.now();
    if (connection.expiresAt.getTime() - now > refreshWindow) return connection;
    const usable = () => connection.expiresAt.getTime() > Date.now() ? connection : undefined;
    if (connection.refreshAttemptedAt && now - connection.refreshAttemptedAt.getTime() < retryDelay) return usable();

    await tx.update(paymentIntegrations).set({ refreshAttemptedAt: new Date(now) }).where(scope);
    try {
      const decoded = tokenRefresh.parse(decryptSellerTokenRing(settings.encryptionKey, settings.previousKey, tenantId, connection.encryptedTokens).data);
      const response = await settings.client.refresh({
        body: { client_id: settings.clientId, client_secret: settings.clientSecret, refresh_token: decoded.refreshToken },
      });
      const seller = sandboxSeller.safeParse(response);
      if (!seller.success || String(seller.data.user_id) !== connection.providerSellerId) return usable();
      const [updated] = await tx.update(paymentIntegrations).set({
        encryptedTokens: encryptSellerTokens(settings.encryptionKey, tenantId, {
          accessToken: seller.data.access_token, refreshToken: seller.data.refresh_token,
        }),
        publicKey: seller.data.public_key?.startsWith("TEST-") ? seller.data.public_key : connection.publicKey,
        expiresAt: new Date(Date.now() + seller.data.expires_in * 1000),
      }).where(scope).returning();
      await tx.insert(financialAudit).values({ tenantId, action: "oauth.test_refreshed" });
      return updated;
    } catch {
      return usable();
    }
  });
}

export async function sandboxSellersDueForRefresh(limit: number) {
  const window = new Date(Date.now() + refreshWindow);
  const settings = sandboxOAuthSettings();
  if (!settings) return 0;
  const cutoff = new Date(Date.now() - retryDelay);
  const rows = await db().select({ tenantId: paymentIntegrations.tenantId }).from(paymentIntegrations)
    .where(and(eq(paymentIntegrations.environment, "sandbox"), lte(paymentIntegrations.expiresAt, window),
      sql`(${paymentIntegrations.refreshAttemptedAt} is null or ${paymentIntegrations.refreshAttemptedAt} <= ${cutoff})`))
    .orderBy(paymentIntegrations.expiresAt, paymentIntegrations.tenantId)
    .limit(limit);
  for (const row of rows) await sandboxSellerConnection(row.tenantId, settings);
  return rows.length;
}

export async function rotateSandboxEncryption(tenantId: string, actorId: string) {
  const settings = sandboxOAuthSettings();
  if (!settings?.previousKey) return false;
  const scope = and(eq(paymentIntegrations.tenantId, tenantId), eq(paymentIntegrations.environment, "sandbox"));
  return db().transaction(async (tx) => {
    const [seller] = await tx.select().from(paymentIntegrations).where(scope).for("update");
    if (!seller) return false;
    const result = decryptSellerTokenRing(settings.encryptionKey, settings.previousKey, tenantId, seller.encryptedTokens);
    if (result.previous) {
      const tokens = z.object({ accessToken: z.string().startsWith("TEST-"), refreshToken: z.string().min(1) }).parse(result.data);
      await tx.update(paymentIntegrations).set({ encryptedTokens: encryptSellerTokens(settings.encryptionKey, tenantId, tokens) }).where(scope);
      await tx.insert(financialAudit).values({ tenantId, actorId, action: "oauth.test_key_rotated" });
    }
    return true;
  });
}
