import { randomUUID } from "node:crypto";
import { and, eq, inArray, isNotNull, lte, sql } from "drizzle-orm";
import { MercadoPagoConfig, PreApproval } from "mercadopago";
import { z } from "zod";
import { appOrigin } from "../app-origin";
import { db } from "../db";
import { billingAccounts, billingPlans, financialAudit } from "../schema";

export function sandboxSubscriptions() {
  const { MP_ENVIRONMENT, MP_ENABLE_TEST_SUBSCRIPTIONS, MP_TEST_BILLING_ACCESS_TOKEN, MP_TEST_BILLING_COLLECTOR_ID,
    MP_TEST_BILLING_PAYER_EMAILS, MP_CLIENT_ID, MP_TEST_BILLING_APP_ID } = process.env;
  const appId = MP_TEST_BILLING_APP_ID || MP_CLIENT_ID;
  if (MP_ENVIRONMENT !== "sandbox" || MP_ENABLE_TEST_SUBSCRIPTIONS !== "true" ||
      !MP_TEST_BILLING_ACCESS_TOKEN?.startsWith("TEST-") || !/^\d+$/.test(MP_TEST_BILLING_COLLECTOR_ID ?? "") ||
      !/^\d+$/.test(appId ?? "") || !MP_TEST_BILLING_PAYER_EMAILS) return;
  try {
    const origin = appOrigin();
    if (!origin) return;
    return { client: new PreApproval(new MercadoPagoConfig({ accessToken: MP_TEST_BILLING_ACCESS_TOKEN, options: { timeout: 8000 } })),
      collectorId: MP_TEST_BILLING_COLLECTOR_ID!, appId: appId!, origin,
      payers: new Set(MP_TEST_BILLING_PAYER_EMAILS.split(",").map((entry) => entry.trim().toLowerCase())) };
  } catch { return; }
}

const providerAgreement = z.object({
  id: z.string().min(3).max(180),
  collector_id: z.number().int().positive(),
  application_id: z.number().int().positive(),
  external_reference: z.uuid(),
  payer_email: z.email().optional(),
  status: z.enum(["pending", "authorized", "paused", "cancelled"]),
  last_modified: z.iso.datetime({ offset: true }),
  auto_recurring: z.object({ currency_id: z.literal("BRL"), transaction_amount: z.number().positive(),
    frequency: z.union([z.literal(1), z.literal(12)]), frequency_type: z.literal("months") }),
  init_point: z.url().optional(),
  summarized: z.object({ charged_amount: z.number().nonnegative().nullish(),
    charged_quantity: z.number().int().nonnegative().nullish(), pending_charge_amount: z.number().nonnegative().nullish(), semaphore: z.string().nullish() }).optional(),
});

export function validatedAgreement(raw: unknown, reference: string, expectedCents: number, collector: string, app: string, cycleMonths: 1 | 12 = 1) {
  const data = providerAgreement.safeParse(raw);
  if (!data.success || data.data.external_reference !== reference || String(data.data.collector_id) !== collector ||
      String(data.data.application_id) !== app || data.data.auto_recurring.frequency !== cycleMonths || Math.abs(data.data.auto_recurring.transaction_amount * 100 - expectedCents) > 0.0001) return;
  return data.data;
}

function hostedCheckout(raw: string | undefined, id: string) {
  if (!raw) return null;
  const url = new URL(raw);
  if (url.protocol !== "https:" || url.username || url.password || url.port ||
      !["www.mercadopago.com.br", "www.mercadopago.com"].includes(url.hostname) ||
      url.pathname !== "/subscriptions/checkout" || url.searchParams.get("preapproval_id") !== id) return null;
  return url.href;
}

type Account = typeof billingAccounts.$inferSelect;
type Sandbox = NonNullable<ReturnType<typeof sandboxSubscriptions>>;

async function applyAgreement(account: Account, raw: unknown, config: Sandbox) {
  const agreement = account.providerReference && validatedAgreement(raw, account.providerReference, account.recurringSnapshotCents ?? account.monthlySnapshotCents ?? 0, config.collectorId, config.appId, account.cycleMonths);
  if (!agreement || (account.providerPayerEmail && agreement.payer_email && agreement.payer_email.toLowerCase() !== account.providerPayerEmail) ||
      (account.providerSubscriptionId && account.providerSubscriptionId !== agreement.id)) return false;
  const state = agreement.status === "cancelled" ? "cancelled" : agreement.status === "paused" || (agreement.summarized?.semaphore === "red" && (agreement.summarized.pending_charge_amount ?? 0) > 0)
    ? "past_due" : agreement.status === "authorized" && (agreement.summarized?.charged_quantity ?? 0) > 0 ? "active" : "pending";
  return db().transaction(async (tx) => {
    const scope = and(eq(billingAccounts.tenantId, account.tenantId), eq(billingAccounts.providerReference, account.providerReference!));
    const [original] = await tx.select().from(billingAccounts).where(scope).for("update");
    if (!original || (original.state === "cancelled" && state !== "cancelled")) return false;
    if (original.providerUpdatedAt && new Date(agreement.last_modified) < original.providerUpdatedAt) return true;
    const chargedCents = agreement.summarized?.charged_amount == null ? original.chargedCents : Math.round(agreement.summarized.charged_amount * 100);
    const changeCents = chargedCents - original.chargedCents;
    await tx.update(billingAccounts).set({
      providerUpdatedAt: new Date(agreement.last_modified), state, providerSubscriptionId: agreement.id,
      providerCheckoutUrl: agreement.status === "pending" ? hostedCheckout(agreement.init_point, agreement.id) : null,
      chargedCents,
      updatedAt: new Date(),
    }).where(scope);
    if (changeCents) await tx.insert(financialAudit).values({ tenantId: account.tenantId, action: "billing.provider_amount_changed",
      reference: account.providerReference, amountCents: changeCents });
    if (original.state !== state) await tx.insert(financialAudit).values({ tenantId: account.tenantId,
      action: `billing.${state}`, reference: account.providerReference });
    return true;
  });
}

export async function beginSandboxSubscription(tenantId: string, actorId: string, slug: string, planKey: string, payer: string, expectedAmount: number, expectedOrderFee: number, cycleMonths: 1 | 12) {
  const config = sandboxSubscriptions();
  if (!config || !config.payers.has(payer)) return "unavailable";
  const account = await db().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${tenantId}, 73))`);
    const [existing] = await tx.select().from(billingAccounts).where(eq(billingAccounts.tenantId, tenantId));
    if (existing && existing.state !== "trial" && existing.state !== "cancelled") return;
    const [plan] = await tx.select().from(billingPlans).where(and(eq(billingPlans.key, planKey), eq(billingPlans.active, true)));
    const recurring = cycleMonths === 12 ? plan?.annualCents : plan?.monthlyCents;
    if (!plan || !recurring || recurring !== expectedAmount || plan.orderFeeCents !== expectedOrderFee) return;
    const start = existing?.state === "trial" && existing.planKey === planKey ? existing.trialUntil : null;
    const payload = { planKey, state: "pending" as const, trialUntil: start, providerReference: randomUUID(),
      monthlySnapshotCents: plan.monthlyCents, recurringSnapshotCents: recurring, cycleMonths, orderFeeSnapshotCents: plan.orderFeeCents,
      providerSubscriptionId: null, providerCheckoutUrl: null, providerPayerEmail: payer,
      chargedCents: 0, providerUpdatedAt: null, reconcileAfter: new Date(), updatedAt: new Date() };
    const [reserved] = await tx.insert(billingAccounts).values({ tenantId, ...payload })
      .onConflictDoUpdate({ target: billingAccounts.tenantId, set: payload }).returning();
    await tx.insert(financialAudit).values({ tenantId, actorId, action: "billing.test_authorization_requested", reference: payload.providerReference });
    return { ...reserved, planName: plan.name };
  });
  if (!account) return "existing";
  try {
    const response = await config.client.create({
      body: {
        auto_recurring: { frequency: account.cycleMonths, frequency_type: "months", currency_id: "BRL",
          transaction_amount: account.recurringSnapshotCents! / 100,
          ...(account.trialUntil && account.trialUntil > new Date() ? { start_date: account.trialUntil.toISOString() } : {}) },
        payer_email: payer, external_reference: account.providerReference!, status: "pending",
        reason: `FoodFlow Pro ${account.planName} (homologação)`,
        back_url: new URL(`/painel/${slug}/planos`, config.origin).href,
      },
      requestOptions: { idempotencyKey: account.providerReference! },
    });
    return await applyAgreement(account, response, config) ? "created" : "unconfirmed";
  } catch {
    // Do not recreate an agreement after an ambiguous response.
    return "unconfirmed";
  }
}

export async function manageSandboxSubscription(tenantId: string, operation: "sync" | "cancel") {
  const config = sandboxSubscriptions();
  if (!config) return false;
  const [account] = await db().select().from(billingAccounts).where(eq(billingAccounts.tenantId, tenantId));
  if (!account?.providerReference || !account.providerPayerEmail || !config.payers.has(account.providerPayerEmail)) return false;
  let id = account.providerSubscriptionId;
  if (!id && operation === "sync") {
    const result = await config.client.search({ options: { payer_email: account.providerPayerEmail, limit: 50 } });
    const matching = result.results?.filter((item) => String(item.external_reference) === account.providerReference) ?? [];
    if (matching.length !== 1) return false;
    id = matching[0].id ?? null;
  }
  if (!id) return false;
  let response = await config.client.get({ id });
  if (response.id !== id || !validatedAgreement(response, account.providerReference, account.recurringSnapshotCents ?? account.monthlySnapshotCents ?? 0, config.collectorId, config.appId, account.cycleMonths)) return false;
  if (operation === "cancel" && response.status !== "cancelled") {
    await config.client.update({ id, body: { status: "cancelled" } });
    response = await config.client.get({ id });
  }
  return applyAgreement(account, response, config);
}

export async function reconcileSandboxSubscriptions(limit = 3) {
  if (!sandboxSubscriptions()) return 0;
  const due = await db().transaction(async (tx) => {
    const rows = await tx.select({ id: billingAccounts.tenantId }).from(billingAccounts).where(and(
      isNotNull(billingAccounts.providerSubscriptionId), inArray(billingAccounts.state, ["pending", "active", "past_due"]),
      lte(billingAccounts.reconcileAfter, new Date()),
    )).orderBy(billingAccounts.reconcileAfter, billingAccounts.tenantId).limit(limit).for("update", { skipLocked: true });
    for (const row of rows) {
      await tx.update(billingAccounts).set({ reconcileAfter: new Date(Date.now() + 3600_000) }).where(eq(billingAccounts.tenantId, row.id));
    }
    return rows;
  });
  let verified = 0;
  for (const { id } of due) {
    try { if (await manageSandboxSubscription(id, "sync")) verified++; } catch { /* Retry on the next scheduled interval. */ }
  }
  return verified;
}
