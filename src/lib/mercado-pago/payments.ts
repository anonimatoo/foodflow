import { and, eq, gt, inArray, isNotNull, lte, sql } from "drizzle-orm";
import { MercadoPagoConfig, Payment, PaymentRefund, User } from "mercadopago";
import { z } from "zod";
import { mercadoPagoEndpoints } from "../app-origin";
import { consumeOrderIngredients } from "../order-ingredient-stock";
import { queueAutomaticPrint } from "../print-queue";
import { db } from "../db";
import { financialAudit, orderItems, orderPayments, orders, paymentIntegrations, products } from "../schema";
import { sandboxSplitEligible } from "./split";
import { decryptSellerTokenRing } from "./encryption";
import { sandboxOAuthSettings, sandboxSellerConnection } from "./oauth";

const tokenInput = z.object({ accessToken: z.string().startsWith("TEST-") });
type Order = typeof orders.$inferSelect;
type Charge = typeof orderPayments.$inferSelect;

export function sandboxReconciliationConfigured() {
  return /^[a-f0-9]{64}$/i.test(process.env.MP_WEBHOOK_SECRET ?? "") && Boolean(sandboxOAuthSettings());
}

export function sandboxPixConfigured() {
  return sandboxReconciliationConfigured() && process.env.MP_ENABLE_TEST_PIX === "true";
}

export function sandboxCardConfigured() {
  return sandboxReconciliationConfigured() && process.env.MP_ENABLE_TEST_CARD === "true";
}

export async function sellerConnection(tenantId: string) {
  const settings = sandboxOAuthSettings();
  if (!settings || !sandboxReconciliationConfigured()) return;
  return sandboxSellerConnection(tenantId, settings);
}

function sellerClient(tenantId: string, encryptedTokens: string) {
  const settings = sandboxOAuthSettings();
  if (!settings) throw new Error("Sandbox indisponível.");
  const { accessToken } = tokenInput.parse(decryptSellerTokenRing(settings.encryptionKey, settings.previousKey, tenantId, encryptedTokens).data);
  return new MercadoPagoConfig({ accessToken, options: { timeout: 8000 } });
}

function paymentOrders() {
  return db().select({ order: orders, charge: orderPayments }).from(orders)
    .innerJoin(orderPayments, and(eq(orderPayments.orderId, orders.id), eq(orderPayments.tenantId, orders.tenantId)));
}

export async function loadPaymentOrder(orderId: string) {
  const [record] = await paymentOrders().where(eq(orders.id, orderId));
  return record;
}

export async function loadOrderByProviderPayment(paymentId: string) {
  const [record] = await paymentOrders().where(eq(orderPayments.providerPaymentId, paymentId));
  return record;
}

const positiveId = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const paymentResult = z.object({
  id: positiveId,
  collector_id: positiveId,
  external_reference: z.uuid(),
  payment_method_id: z.string().min(1),
  payment_type_id: z.string().optional(),
  currency_id: z.literal("BRL"),
  live_mode: z.literal(false),
  transaction_amount: z.number().finite().positive(),
  transaction_amount_refunded: z.number().finite().nonnegative().nullish(),
  date_last_updated: z.iso.datetime({ offset: true }),
  date_approved: z.iso.datetime({ offset: true }).nullish(),
  status: z.enum(["approved", "pending", "in_process", "rejected", "cancelled", "refunded", "charged_back"]),
  transaction_details: z.object({ net_received_amount: z.number().finite().nonnegative().nullish() }).nullish(),
  application_fee: z.number().finite().nonnegative().nullish(),
  fee_details: z.array(z.object({ type: z.string().optional(), amount: z.number().finite().nonnegative().optional() })).optional(),
  point_of_interaction: z.object({ transaction_data: z.object({ qr_code: z.string().max(4096).optional() }).optional() }).optional(),
});

function toCents(value: number) {
  const cents = Math.round(value * 100);
  return Number.isSafeInteger(cents) && Math.abs(cents / 100 - value) < 1e-7 ? cents : null;
}

export async function applyPaymentEvidence(orderId: string, raw: unknown, expectedPaymentId?: string) {
  const parsed = paymentResult.safeParse(raw);
  if (!parsed.success) return false;
  const evidence = parsed.data;
  const id = String(evidence.id);
  if (expectedPaymentId && id !== expectedPaymentId) return false;
  const reference = await loadPaymentOrder(orderId);
  if (!reference) return false;
  return db().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${reference.order.tenantId}, 0))`);
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
    if (!order || order.totalCents === null) return false;
    const [charge] = await tx.select().from(orderPayments).where(eq(orderPayments.orderId, order.id));
    const validMethod = charge?.method === "pix" ? evidence.payment_method_id === "pix" :
      ["credit_card", "debit_card", "prepaid_card"].includes(evidence.payment_type_id ?? "") && evidence.payment_method_id !== "pix";
    if (!charge || !validMethod || charge.tenantId !== order.tenantId || evidence.external_reference !== order.id ||
        String(evidence.collector_id) !== charge.sellerId || toCents(evidence.transaction_amount) !== order.totalCents ||
        (charge.providerPaymentId && charge.providerPaymentId !== id)) return false;

    const reportedFee = evidence.application_fee ?? evidence.fee_details?.find((fee) => fee.type === "marketplace_fee" || fee.type === "application_fee")?.amount;
    const awaitingFee = evidence.status === "approved" && (charge.commissionCents > 0 || reportedFee !== undefined)
      && toCents(reportedFee ?? 0) !== charge.commissionCents;

    const providerFee = evidence.fee_details?.find((fee) => fee.type === "mercadopago_fee")?.amount;
    const providerNet = evidence.transaction_details?.net_received_amount;
    const updatedAt = new Date(evidence.date_last_updated);
    const refundedCents = toCents(evidence.transaction_amount_refunded ?? 0);
    if (refundedCents === null || refundedCents > order.totalCents) return false;
    if (evidence.status === "approved" && !evidence.date_approved) return false;
    const accepted = evidence.status === "approved" && refundedCents === 0;
    const duplicate = charge.providerUpdatedAt?.getTime() === updatedAt.getTime();
    const retryRelease = duplicate && !awaitingFee && accepted && order.financialStatus === "approved" &&
      order.operationalStatus === "awaiting_payment" && new Date() < order.expiresAt;
    if (charge.providerUpdatedAt && (updatedAt < charge.providerUpdatedAt || (duplicate && !retryRelease))) return true;

    const map = { pending: "awaiting_payment", in_process: "processing", approved: "approved", rejected: "refused",
      cancelled: "cancelled", refunded: "refunded", charged_back: "disputed" } as const;
    // Mercado Pago can report an approved payment with a positive refunded amount.
    const status = evidence.status === "approved" && refundedCents > 0
      ? refundedCents === order.totalCents ? "refunded" : "partially_refunded"
      : map[evidence.status];
    const final = ["approved", "partially_refunded", "refunded", "disputed", "cancelled", "expired"].includes(order.financialStatus);
    if (final && (status === "awaiting_payment" || status === "processing" || status === "refused")) return true;
    if (status === "approved" && ["partially_refunded", "refunded", "disputed"].includes(order.financialStatus)) return true;
    if (status === "partially_refunded" && ["refunded", "disputed"].includes(order.financialStatus)) return true;

    let ingredientShortage = false;
    let release = accepted && !awaitingFee && order.operationalStatus === "awaiting_payment" &&
      new Date(evidence.date_approved!) <= order.expiresAt && new Date() < order.expiresAt;
    if (release) {
      const items = await tx.select({ productId: orderItems.productId, quantity: orderItems.quantity })
        .from(orderItems).where(and(eq(orderItems.tenantId, order.tenantId), eq(orderItems.orderId, order.id)));
      const inventory = await tx.select({ id: products.id, stock: products.stock })
        .from(products).where(and(eq(products.tenantId, order.tenantId), inArray(products.id, items.map((item) => item.productId))))
        .for("update");
      const quantities = new Map(items.map((item) => [item.productId, item.quantity]));
      release = items.length > 0 && items.length === inventory.length &&
        inventory.every((product) => product.stock === null || product.stock >= quantities.get(product.id)!);
      if (release && !await consumeOrderIngredients(tx, order.tenantId, order.id)) {
        ingredientShortage = true;
        release = false;
      }
      if (release) {
        for (const product of inventory) {
          if (product.stock !== null) await tx.update(products).set({ stock: product.stock - quantities.get(product.id)! })
            .where(and(eq(products.id, product.id), eq(products.tenantId, order.tenantId)));
        }
      }
    }
    await tx.update(orderPayments).set({
      providerPaymentId: id, providerUpdatedAt: updatedAt,
      confirmedAt: charge.confirmedAt ?? (evidence.date_approved ? new Date(evidence.date_approved) : null),
      providerFeeCents: providerFee == null ? charge.providerFeeCents : toCents(providerFee),
      providerNetCents: providerNet == null ? charge.providerNetCents : toCents(providerNet),
      pixCode: evidence.point_of_interaction?.transaction_data?.qr_code ?? charge.pixCode,
    }).where(eq(orderPayments.orderId, order.id));
    await tx.update(orders).set({
      financialStatus: status,
      operationalStatus: release ? "confirmed" : order.operationalStatus,
    }).where(eq(orders.id, order.id));
    if (release) await queueAutomaticPrint(tx, order.tenantId, order.id);
    if (order.financialStatus !== status || (!duplicate && (awaitingFee || ingredientShortage)) || (duplicate && release)) {
      await tx.insert(financialAudit).values({
        tenantId: order.tenantId, reference: order.id,
        action: awaitingFee ? "payment.commission_review" : ingredientShortage ? "payment.ingredient_shortage" : `payment.${status}`,
      });
    }
    return true;
  });
}

export async function openPix(order: Order, charge: Charge, seller: typeof paymentIntegrations.$inferSelect) {
  if (!sandboxPixConfigured() || charge.method !== "pix" || !order.checkout || !order.totalCents || charge.sellerId !== seller.providerSellerId ||
      order.tenantId !== seller.tenantId || Date.now() >= order.expiresAt.getTime()) return false;
  if (charge.providerPaymentId) return true;
  // An existing charge keeps its rate. A change in sandbox eligibility prevents new provider calls.
  if (charge.commissionCents && !sandboxSplitEligible(charge.sellerId)) return false;
  const endpoints = mercadoPagoEndpoints();
  if (!endpoints) return false;
  const notification = new URL(endpoints.webhook);
  notification.searchParams.set("order", order.id);
  const payment = await new Payment(sellerClient(order.tenantId, seller.encryptedTokens)).create({
    body: {
      transaction_amount: order.totalCents / 100, application_fee: charge.commissionCents ? charge.commissionCents / 100 : undefined, payment_method_id: "pix", description: `Pedido FoodFlow #${order.number}`,
      external_reference: order.id, notification_url: notification.href, date_of_expiration: order.expiresAt.toISOString(),
      payer: { email: order.checkout.email },
    },
    requestOptions: { idempotencyKey: order.id },
  });
  return applyPaymentEvidence(order.id, payment);
}

export async function reconcilePayment(order: Order, charge: Charge, paymentId: string) {
  const seller = await sellerConnection(order.tenantId);
  if (!seller || seller.providerSellerId !== charge.sellerId) return false;
  const data = await new Payment(sellerClient(order.tenantId, seller.encryptedTokens)).get({ id: paymentId });
  return applyPaymentEvidence(order.id, data, paymentId);
}

const cardTokenInput = z.object({
  token: z.string().min(8).max(512),
  issuerId: z.coerce.string().regex(/^\d{1,12}$/).transform(Number).optional(),
  paymentMethodId: z.string().regex(/^[a-z0-9_]{1,30}$/).refine((value) => value !== "pix"),
  installments: z.number().int().min(1).max(12),
  document: z.object({ type: z.enum(["CPF", "CNPJ"]), number: z.string().regex(/^\d{11,14}$/) }).optional(),
});

export async function openCardPayment(order: Order, charge: Charge, seller: typeof paymentIntegrations.$inferSelect, input: unknown) {
  if (!sandboxCardConfigured() || charge.method !== "card" || !order.checkout || !order.totalCents ||
      seller.tenantId !== order.tenantId || seller.providerSellerId !== charge.sellerId || !seller.publicKey?.startsWith("TEST-") ||
      Date.now() >= order.expiresAt.getTime()) return false;
  if (charge.providerPaymentId) return true;

  const card = cardTokenInput.safeParse(input);
  if (!card.success || card.data.installments > (order.checkout.maxInstallments ?? 12)) return false;
  // An existing charge keeps its rate. A change in sandbox eligibility prevents new provider calls.
  if (charge.commissionCents && !sandboxSplitEligible(charge.sellerId)) return false;
  const endpoints = mercadoPagoEndpoints();
  if (!endpoints) return false;
  const notification = new URL(endpoints.webhook);
  notification.searchParams.set("order", order.id);
  const payment = await new Payment(sellerClient(order.tenantId, seller.encryptedTokens)).create({
    body: {
      transaction_amount: order.totalCents / 100, application_fee: charge.commissionCents ? charge.commissionCents / 100 : undefined, description: `Pedido FoodFlow #${order.number}`,
      token: card.data.token, installments: card.data.installments, issuer_id: card.data.issuerId,
      payment_method_id: card.data.paymentMethodId, external_reference: order.id, notification_url: notification.href,
      payer: { email: order.checkout.email, identification: card.data.document },
    },
    requestOptions: { idempotencyKey: order.id },
  });
  return applyPaymentEvidence(order.id, payment);
}

export async function reverseSandboxPayment(order: Order, charge: Charge, operation: "cancel" | "refund") {
  if (!charge.providerPaymentId) return false;
  const seller = await sellerConnection(order.tenantId);
  if (!seller || seller.providerSellerId !== charge.sellerId) return false;
  const config = sellerClient(order.tenantId, seller.encryptedTokens);
  const client = new Payment(config);
  const current = paymentResult.safeParse(await client.get({ id: charge.providerPaymentId }));
  if (!current.success || String(current.data.id) !== charge.providerPaymentId ||
      !await applyPaymentEvidence(order.id, current.data, charge.providerPaymentId)) return false;

  if (operation === "cancel") {
    if (current.data.status === "cancelled") return true;
    if (!["pending", "in_process"].includes(current.data.status)) return false;
    const response = await client.cancel({ id: charge.providerPaymentId, requestOptions: { idempotencyKey: `${order.id}-cancel` } });
    return applyPaymentEvidence(order.id, response, charge.providerPaymentId);
  }
  if (current.data.status === "refunded" || (current.data.status === "approved" &&
      current.data.transaction_amount_refunded != null && toCents(current.data.transaction_amount_refunded) === order.totalCents)) return true;
  if (current.data.status !== "approved" || (current.data.transaction_amount_refunded ?? 0) > 0) return false;
  const refund = await new PaymentRefund(config).total({
    payment_id: charge.providerPaymentId, requestOptions: { idempotencyKey: `${order.id}-refund` },
  });
  if (!refund.id) return false;
  return reconcilePayment(order, charge, charge.providerPaymentId);
}

export async function reconcileSandboxBatch(limit = 10) {
  if (!sandboxReconciliationConfigured()) return { checked: 0, updated: 0 };
  const candidates = await db().transaction(async (tx) => {
    const due = await tx.select({ order: orders, charge: orderPayments }).from(orderPayments)
      .innerJoin(orders, and(eq(orderPayments.orderId, orders.id), eq(orderPayments.tenantId, orders.tenantId)))
      .where(and(
        isNotNull(orderPayments.providerPaymentId), lte(orderPayments.reconcileAfter, new Date()),
        inArray(orders.financialStatus, ["awaiting_payment", "processing", "approved", "partially_refunded", "expired"]),
        gt(orders.createdAt, sql`now() - interval '7 days'`),
      ))
      .orderBy(orderPayments.reconcileAfter, orderPayments.orderId)
      .limit(limit).for("update", { of: orderPayments, skipLocked: true });
    for (const { order } of due) {
      await tx.update(orderPayments).set({
        reconcileAfter: new Date(Date.now() + (order.financialStatus === "approved" ? 3600_000 : 300_000)),
      }).where(eq(orderPayments.orderId, order.id));
    }
    return due;
  });
  let updated = 0;
  for (const { order, charge } of candidates) {
    try {
      if (await reconcilePayment(order, charge, charge.providerPaymentId!)) updated++;
    } catch { /* The claim has a bounded retry window. */ }
  }
  return { checked: candidates.length, updated };
}

export async function checkSandboxSeller(tenantId: string) {
  const settings = sandboxOAuthSettings();
  if (!settings) return "unconfigured";
  const seller = await sandboxSellerConnection(tenantId, settings);
  if (!seller) return "disconnected";
  try {
    const account = await new User(sellerClient(tenantId, seller.encryptedTokens)).get();
    return String(account.id) === seller.providerSellerId ? "verified" : "mismatch";
  } catch { return "unavailable"; }
}

export async function expireSandboxOrders(limit = 30) {
  if (!sandboxReconciliationConfigured()) return 0;
  return db().transaction(async (tx) => {
    const due = await tx.select({ id: orders.id, tenantId: orders.tenantId })
      .from(orders).innerJoin(orderPayments, eq(orderPayments.orderId, orders.id))
      .where(and(lte(orders.expiresAt, new Date()), inArray(orders.financialStatus, ["awaiting_payment", "processing"])))
      .orderBy(orders.expiresAt, orders.id).limit(limit).for("update", { of: orders, skipLocked: true });
    for (const order of due) {
      await tx.update(orders).set({ financialStatus: "expired" }).where(eq(orders.id, order.id));
      await tx.insert(financialAudit).values({ tenantId: order.tenantId, action: "payment.expired", reference: order.id });
    }
    return due.length;
  });
}
