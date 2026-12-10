import type { MenuTheme } from "./menu-theme";
import type { OptionGroup, OptionSelection } from "./product-options";
import { sql } from "drizzle-orm";
import { boolean, bigint, check, foreignKey, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

export const restaurantRole = pgEnum("restaurant_role", ["owner", "manager", "attendant", "cashier", "kitchen", "driver"]);

export const tenants = pgTable("tenants", {
  id: uuid().primaryKey().defaultRandom(),
  slug: text().notNull().unique(),
  tradeName: text().notNull(),
  legalName: text().notNull(),
  cnpj: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, (table) => [check("valid_cnpj_format", sql`${table.cnpj} ~ '^[0-9]{14}$'`)]);

export const users = pgTable("users", {
  id: uuid().primaryKey().defaultRandom(),
  email: text().notNull().unique(),
  passwordHash: text().notNull(),
});

export const memberships = pgTable("memberships", {
  tenantId: uuid().notNull().references(() => tenants.id, { onDelete: "cascade" }),
  userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
  role: restaurantRole().notNull(),
}, (table) => [
  primaryKey({ columns: [table.tenantId, table.userId] }),
  index("membership_user_idx").on(table.userId),
]);

export const sessions = pgTable("sessions", {
  tokenHash: text().primaryKey(),
  userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
}, (table) => [index("session_expiry_idx").on(table.expiresAt)]);

export const loginLimits = pgTable("login_limits", {
  key: text().primaryKey(),
  attempts: integer().notNull(),
  resetAt: timestamp({ withTimezone: true }).notNull(),
}, (table) => [index("login_limit_expiry_idx").on(table.resetAt)]);

export const menuCategories = pgTable("menu_categories", {
  id: uuid().primaryKey().defaultRandom(),
  tenantId: uuid().notNull().references(() => tenants.id, { onDelete: "cascade" }),
  parentId: uuid(),
  name: text().notNull(),
  sortOrder: integer().notNull().default(0),
}, (table) => [
  unique("menu_category_tenant_id").on(table.tenantId, table.id),
  unique("menu_category_sibling_name").on(table.tenantId, table.parentId, table.name).nullsNotDistinct(),
  foreignKey({ columns: [table.tenantId, table.parentId], foreignColumns: [table.tenantId, table.id] }),
  check("menu_category_not_own_parent", sql`${table.parentId} is distinct from ${table.id}`),
]);

export const products = pgTable("products", {
  id: uuid().primaryKey().defaultRandom(),
  tenantId: uuid().notNull().references(() => tenants.id, { onDelete: "cascade" }),
  name: text().notNull(),
  description: text().notNull(),
  priceCents: integer().notNull(),
  imageUrl: text(),
  photoUrls: jsonb().$type<string[]>().notNull().default([]),
  importWithdrawn: boolean().notNull().default(false),
  categoryId: uuid(),
  ingredients: text().notNull().default(""),
  isActive: boolean().notNull().default(true),
  featured: boolean().notNull().default(false),
  sortOrder: integer().notNull().default(0),
  stock: integer(),
  promotionalPriceCents: integer(),
  promoStartsAt: timestamp({ withTimezone: true }),
  promoEndsAt: timestamp({ withTimezone: true }),
  optionGroups: jsonb().$type<OptionGroup[]>().notNull().default([]),
  comboItems: jsonb().$type<string[]>().notNull().default([]),
}, (table) => [
  index("product_tenant_idx").on(table.tenantId),
  index("product_menu_listing_idx").on(table.tenantId, table.isActive, table.sortOrder),
  foreignKey({ columns: [table.tenantId, table.categoryId], foreignColumns: [menuCategories.tenantId, menuCategories.id] }),
  check("withdrawn_product_inactive", sql`not ${table.importWithdrawn} or not ${table.isActive}`),
  check("product_photo_limit", sql`jsonb_typeof(${table.photoUrls}) = 'array' and jsonb_array_length(${table.photoUrls}) <= 6`),
  check("product_stock_nonnegative", sql`${table.stock} >= 0`),
  check("product_promo_valid", sql`(
    (${table.promotionalPriceCents} is null and ${table.promoStartsAt} is null and ${table.promoEndsAt} is null)
    or
    (${table.promotionalPriceCents} is not null and ${table.promotionalPriceCents} > 0 and ${table.promotionalPriceCents} < ${table.priceCents}
      and ${table.promoStartsAt} is not null and ${table.promoEndsAt} is not null and ${table.promoStartsAt} < ${table.promoEndsAt})
  )`),
  unique("product_tenant_id_unique").on(table.tenantId, table.id),
  check("product_price_positive", sql`${table.priceCents} > 0`),
]);

export const financialState = pgEnum("financial_state", [
  "awaiting_payment", "processing", "approved", "refused", "expired", "cancelled", "partially_refunded", "refunded", "disputed",
]);
export const operationalState = pgEnum("operational_state", [
  "draft", "received", "awaiting_payment", "confirmed", "preparing", "ready", "awaiting_pickup", "out_for_delivery",
  "delivered", "completed", "cancelled",
]);

export const orderSequences = pgTable("order_sequences", {
  tenantId: uuid().primaryKey().references(() => tenants.id),
  lastNumber: integer().notNull(),
}, (table) => [check("order_sequence_positive", sql`${table.lastNumber} > 0`)]);

export const orders = pgTable("orders", {
  id: uuid().primaryKey().defaultRandom(),
  tenantId: uuid().notNull().references(() => tenants.id),
  number: integer().notNull(),
  idempotencyKey: uuid().notNull(),
  requestHash: text().notNull(),
  subtotalCents: bigint({ mode: "number" }).notNull(),
  financialStatus: financialState().notNull().default("awaiting_payment"),
  operationalStatus: operationalState().notNull().default("awaiting_payment"),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  checkout: jsonb().$type<{
    customerName: string; email: string; phone: string; modality: "pickup" | "delivery"; address: string;
    shopName: string; legalName: string; cnpj: string; preparationMinutes: number; termsVersion: string; maxInstallments?: number; whatsappReminder?: boolean;
  }>(),
  consumerPrivate: boolean().notNull().default(false),
  deliveryFeeCents: integer().notNull().default(0),
  discountCents: bigint({ mode: "number" }).notNull().default(0),
  totalCents: bigint({ mode: "number" }),
}, (table) => [
  check("order_total_consistent", sql`${table.deliveryFeeCents} >= 0 and ${table.discountCents} >= 0
    and (${table.totalCents} is null or (${table.totalCents} > 0 and ${table.totalCents} = ${table.subtotalCents} + ${table.deliveryFeeCents} - ${table.discountCents}))`),
  check("order_subtotal_positive", sql`${table.subtotalCents} > 0`),
  check("order_expiry_after_creation", sql`${table.expiresAt} > ${table.createdAt}`),
  unique("order_tenant_id_unique").on(table.tenantId, table.id),
  unique("order_tenant_number_unique").on(table.tenantId, table.number),
  unique("order_tenant_request_unique").on(table.tenantId, table.idempotencyKey),
]);

export const orderItems = pgTable("order_items", {
  id: uuid().primaryKey().defaultRandom(),
  tenantId: uuid().notNull(),
  orderId: uuid().notNull(),
  productId: uuid().notNull(),
  productName: text().notNull(),
  description: text(),
  imageUrl: text(),
  notes: text(),
  listPriceCents: integer(),
  options: jsonb().$type<OptionSelection[]>().notNull().default([]),
  comboItems: jsonb().$type<string[]>().notNull().default([]),
  unitPriceCents: integer().notNull(),
  quantity: integer().notNull(),
}, (table) => [
  foreignKey({ columns: [table.tenantId, table.orderId], foreignColumns: [orders.tenantId, orders.id] }),
  foreignKey({ columns: [table.tenantId, table.productId], foreignColumns: [products.tenantId, products.id] }),
  unique("order_product_unique").on(table.orderId, table.productId),
  check("order_unit_price_positive", sql`${table.unitPriceCents} > 0`),
  check("order_item_quantity_valid", sql`${table.quantity} between 1 and 20`),
]);

export const tenantSettings = pgTable("tenant_settings", {
  tenantId: uuid().primaryKey().references(() => tenants.id, { onDelete: "cascade" }),
  logoUrl: text(),
  menuTheme: jsonb().$type<MenuTheme>(),
  bannerUrl: text(),
  brandColor: text().notNull().default("#047857"),
  businessAddress: text(),
  cancellationPolicy: text(),
  maxInstallments: integer().notNull().default(12),
  whatsapp: text(),
  preparationMinutes: integer(),
  deliveryFeeCents: integer(),
  minimumCents: integer().notNull().default(0),
  serviceHours: jsonb().$type<{ days: number[]; opening: string; closing: string }>(),
}, (table) => [
  check("restaurant_delivery_rules", sql`${table.minimumCents} >= 0 and ${table.deliveryFeeCents} >= 0 and ${table.preparationMinutes} between 1 and 720`),
  check("tenant_brand_color_hex", sql`${table.brandColor} ~ '^#[0-9A-Fa-f]{6}$'`),
  check("tenant_installments_range", sql`${table.maxInstallments} between 1 and 12`),
  check("tenant_whatsapp_brazil", sql`${table.whatsapp} ~ '^55[1-9][1-9][0-9]{8,9}$'`),
]);

export const paymentIntegrations = pgTable("payment_integrations", {
  tenantId: uuid().notNull().references(() => tenants.id, { onDelete: "cascade" }),
  environment: text().notNull(),
  providerSellerId: text().notNull(),
  encryptedTokens: text().notNull(),
  publicKey: text(),
  refreshAttemptedAt: timestamp({ withTimezone: true }),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  connectedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.tenantId, table.environment] }),
  check("payment_environment_known", sql`${table.environment} in ('sandbox', 'production')`),
]);

export const paymentOAuthStates = pgTable("payment_oauth_states", {
  stateHash: text().primaryKey(),
  tenantId: uuid().notNull().references(() => tenants.id, { onDelete: "cascade" }),
  ownerId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  consumedAt: timestamp({ withTimezone: true }),
}, (table) => [
  unique("payment_oauth_pending_tenant").on(table.tenantId),
  index("payment_oauth_expiry_idx").on(table.expiresAt),
]);

export const orderPayments = pgTable("order_payments", {
  tenantId: uuid().notNull(),
  orderId: uuid().primaryKey(),
  sellerId: text().notNull(),
  commissionCents: bigint({ mode: "number" }).notNull().default(0),
  providerFeeCents: bigint({ mode: "number" }),
  providerNetCents: bigint({ mode: "number" }),
  confirmedAt: timestamp({ withTimezone: true }),
  method: text().$type<"pix" | "card">().notNull().default("pix"),
  providerPaymentId: text().unique(),
  pixCode: text(),
  providerUpdatedAt: timestamp({ withTimezone: true }),
  reconcileAfter: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  foreignKey({ columns: [table.tenantId, table.orderId], foreignColumns: [orders.tenantId, orders.id] }),
  index("order_payment_reconcile_idx").on(table.reconcileAfter, table.orderId),
  check("order_commission_nonnegative", sql`${table.commissionCents} >= 0`),
  check("order_payment_method", sql`${table.method} in ('pix', 'card')`),
]);

export const menuAssets = pgTable("menu_assets", {
  id: uuid().primaryKey(),
  tenantId: uuid().notNull().references(() => tenants.id, { onDelete: "cascade" }),
  publicId: text().notNull().unique(),
  url: text().notNull(),
  thumbnailUrl: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("menu_asset_tenant_idx").on(table.tenantId, table.createdAt)]);

export const catalogImportBatches = pgTable("catalog_import_batches", {
  id: uuid().primaryKey().defaultRandom(),
  tenantId: uuid().notNull().references(() => tenants.id, { onDelete: "cascade" }),
  actorId: uuid().notNull().references(() => users.id),
  digest: text().notNull(),
  source: text().$type<"csv" | "json" | "xlsx" | "pdf" | "photo" | "text">().notNull(),
  snapshots: jsonb().$type<{ id: string; row: Record<string, unknown> }[]>().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  withdrawnAt: timestamp({ withTimezone: true }),
}, (table) => [
  unique("catalog_import_content").on(table.tenantId, table.digest),
  index("catalog_import_history").on(table.tenantId, table.createdAt),
]);

export const messageBudgets = pgTable("message_budgets", {
  tenantId: uuid().primaryKey().references(() => tenants.id, { onDelete: "cascade" }),
  monthlyMicros: bigint({ mode: "number" }).notNull().default(0),
  dailyLimit: integer().notNull().default(30),
  allowPaid: boolean().notNull().default(false),
}, (table) => [check("message_budget_nonnegative", sql`${table.monthlyMicros} >= 0`),
  check("message_budget_daily_range", sql`${table.dailyLimit} between 0 and 5000`)]);

export const messageReservations = pgTable("message_reservations", {
  tenantId: uuid().notNull().references(() => tenants.id, { onDelete: "cascade" }),
  eventHash: text().notNull(),
  billingMonth: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  micros: bigint({ mode: "number" }).notNull(),
  state: text().$type<"reserved" | "consumed" | "released">().notNull().default("reserved"),
}, (table) => [
  primaryKey({ columns: [table.tenantId, table.eventHash] }),
  index("messages_by_billing_month").on(table.tenantId, table.billingMonth),
  index("messages_by_billing_day").on(table.tenantId, table.createdAt),
  check("message_reservation_valid", sql`${table.micros} >= 0 and ${table.state} in ('reserved', 'consumed', 'released')`),
]);

export const checkoutCoupons = pgTable("checkout_coupons", {
  id: uuid().primaryKey().defaultRandom(),
  tenantId: uuid().notNull().references(() => tenants.id),
  code: text().notNull(),
  kind: text().$type<"fixed" | "percent">().notNull(),
  amount: integer().notNull(),
  minimumCents: integer().notNull().default(0),
  active: boolean().notNull().default(true),
  maxUses: integer(),
  expiresAt: timestamp({ withTimezone: true }),
}, (table) => [
  unique("checkout_coupon_tenant_code").on(table.tenantId, table.code),
  unique("checkout_coupon_tenant_id").on(table.tenantId, table.id),
  check("checkout_coupon_terms_valid", sql`${table.amount} > 0 and ${table.minimumCents} >= 0
    and (${table.maxUses} is null or ${table.maxUses} > 0)
    and (${table.kind} = 'fixed' or (${table.kind} = 'percent' and ${table.amount} < 10000))`),
]);

export const couponRedemptions = pgTable("coupon_redemptions", {
  tenantId: uuid().notNull(),
  orderId: uuid().primaryKey(),
  couponId: uuid().notNull(),
  discountCents: bigint({ mode: "number" }).notNull(),
}, (table) => [
  foreignKey({ columns: [table.tenantId, table.orderId], foreignColumns: [orders.tenantId, orders.id] }),
  foreignKey({ columns: [table.tenantId, table.couponId], foreignColumns: [checkoutCoupons.tenantId, checkoutCoupons.id] }),
  index("coupon_redemptions_by_coupon").on(table.tenantId, table.couponId),
  check("coupon_positive_redemption", sql`${table.discountCents} > 0`),
]);

export const billingPlans = pgTable("billing_plans", {
  key: text().primaryKey(),
  name: text().notNull(),
  monthlyCents: integer().notNull(),
  annualCents: integer(),
  orderFeeCents: integer().notNull(),
  trialDays: integer().notNull().default(0),
  active: boolean().notNull().default(true),
}, (table) => [
  check("billing_plan_annual_valid", sql`${table.annualCents} > 0`),
  check("billing_plan_amounts_valid", sql`${table.monthlyCents} >= 0 and ${table.orderFeeCents} >= 0 and ${table.trialDays} between 0 and 365`),
]);

export const billingAccounts = pgTable("billing_accounts", {
  tenantId: uuid().primaryKey().references(() => tenants.id),
  planKey: text().notNull().references(() => billingPlans.key),
  state: text().$type<"trial" | "pending" | "active" | "past_due" | "cancelled">().notNull(),
  trialUntil: timestamp({ withTimezone: true }),
  monthlySnapshotCents: integer(),
  recurringSnapshotCents: integer(),
  cycleMonths: integer().$type<1 | 12>().notNull().default(1),
  orderFeeSnapshotCents: integer(),
  providerReference: uuid().unique(),
  providerSubscriptionId: text().unique(),
  providerCheckoutUrl: text(),
  providerPayerEmail: text(),
  chargedCents: bigint({ mode: "number" }).notNull().default(0),
  providerUpdatedAt: timestamp({ withTimezone: true }),
  reconcileAfter: timestamp({ withTimezone: true }).notNull().defaultNow(),
  overrideKind: text().$type<"fixed" | "percent">(),
  overrideAmount: integer(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("billing_accounts_reconcile_idx").on(table.reconcileAfter, table.tenantId),
  check("billing_account_cycle_valid", sql`${table.cycleMonths} in (1, 12) and (${table.recurringSnapshotCents} is null or ${table.recurringSnapshotCents} > 0)`),
  check("billing_account_state_valid", sql`${table.state} in ('trial', 'pending', 'active', 'past_due', 'cancelled')`),
  check("billing_account_override_valid", sql`(${table.overrideKind} is null and ${table.overrideAmount} is null) or
    (${table.overrideKind} is not null and ${table.overrideAmount} is not null and ${table.overrideAmount} >= 0 and
    (${table.overrideKind} = 'fixed' or (${table.overrideKind} = 'percent' and ${table.overrideAmount} < 10000)))`),
]);

export const financialAudit = pgTable("financial_audit", {
  id: uuid().primaryKey().defaultRandom(),
  tenantId: uuid().references(() => tenants.id),
  actorId: uuid().references(() => users.id),
  action: text().notNull(),
  amountCents: bigint({ mode: "number" }),
  reference: text(),
  occurredAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("financial_audit_tenant_time").on(table.tenantId, table.occurredAt)]);

export const metaConversations = pgTable("meta_conversations", {
  tenantId: uuid().notNull().references(() => tenants.id),
  peerHash: text().notNull(),
  lastInboundAt: timestamp({ withTimezone: true }).notNull(),
  optedOut: boolean().notNull().default(false),
}, (table) => [primaryKey({ columns: [table.tenantId, table.peerHash] })]);

export const pricingRecommendations = pgTable("pricing_recommendations", {
  id: uuid().primaryKey().defaultRandom(),
  tenantId: uuid().notNull().references(() => tenants.id),
  actorId: uuid().notNull().references(() => users.id),
  projectedOrderCount: integer().notNull(),
  planKey: text().notNull().references(() => billingPlans.key),
  planName: text().notNull(),
  projectedMonthlyCents: bigint({ mode: "number" }).notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("pricing_history_tenant_time").on(table.tenantId, table.createdAt)]);

export const platformOperatingCosts = pgTable("platform_operating_costs", {
  id: uuid().primaryKey().defaultRandom(),
  actorId: uuid().notNull().references(() => users.id),
  description: text().notNull(),
  amountCents: integer().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check("platform_operating_cost_positive", sql`${table.amountCents} > 0`),
  index("platform_operating_cost_created").on(table.createdAt),
]);

export const printDevices = pgTable("print_devices", {
  id: uuid().primaryKey().defaultRandom(),
  tenantId: uuid().notNull().references(() => tenants.id),
  name: text().notNull(),
  sector: text().notNull(),
  width: integer().$type<58 | 80>().notNull(),
  tokenHash: text().notNull().unique(),
  active: boolean().notNull().default(true),
  automatic: boolean().notNull().default(false),
  lastSeenAt: timestamp({ withTimezone: true }),
}, (table) => [
  unique("print_device_tenant_id").on(table.tenantId, table.id),
  check("print_device_width", sql`${table.width} in (58, 80)`),
]);

export const printJobs = pgTable("print_jobs", {
  id: uuid().primaryKey().defaultRandom(),
  tenantId: uuid().notNull(),
  orderId: uuid().notNull(),
  deviceId: uuid().notNull(),
  requestedBy: uuid().references(() => users.id),
  requestKey: text().notNull(),
  status: text().$type<"pending" | "leased" | "sent" | "failed" | "uncertain">().notNull().default("pending"),
  attempts: integer().notNull().default(0),
  availableAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  lease: uuid(),
  leaseUntil: timestamp({ withTimezone: true }),
  result: text(),
}, (table) => [
  foreignKey({ columns: [table.tenantId, table.orderId], foreignColumns: [orders.tenantId, orders.id] }),
  foreignKey({ columns: [table.tenantId, table.deviceId], foreignColumns: [printDevices.tenantId, printDevices.id] }),
  unique("print_job_once").on(table.tenantId, table.orderId, table.deviceId, table.requestKey),
  index("print_job_poll").on(table.deviceId, table.status, table.availableAt),
  check("print_job_status", sql`${table.status} in ('pending', 'leased', 'sent', 'failed', 'uncertain')`),
]);

export const ingredients = pgTable("ingredients", {
  id: uuid().primaryKey().defaultRandom(),
  tenantId: uuid().notNull().references(() => tenants.id),
  name: text().notNull(),
  unit: text().$type<"g" | "ml" | "un">().notNull(),
  balance: integer().notNull().default(0),
  minimum: integer().notNull().default(0),
  costCents: integer(),
  costQuantity: integer(),
}, (table) => [
  unique("ingredient_tenant_id").on(table.tenantId, table.id),
  unique("ingredient_name_tenant").on(table.tenantId, table.name),
  check("ingredient_nonnegative", sql`${table.balance} >= 0 and ${table.minimum} >= 0`),
  check("ingredient_unit_allowed", sql`${table.unit} in ('g', 'ml', 'un')`),
  check("ingredient_cost_complete", sql`(${table.costCents} is null and ${table.costQuantity} is null)
    or (${table.costCents} is not null and ${table.costCents} >= 0 and ${table.costQuantity} is not null and ${table.costQuantity} > 0)`),
]);

export const ingredientMovements = pgTable("ingredient_movements", {
  tenantId: uuid().notNull(),
  requestId: uuid().notNull(),
  ingredientId: uuid().notNull(),
  actorId: uuid().notNull().references(() => users.id),
  kind: text().$type<"purchase" | "consumption" | "waste">().notNull(),
  quantity: integer().notNull(),
  costCents: integer(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.tenantId, table.requestId] }),
  foreignKey({ columns: [table.tenantId, table.ingredientId], foreignColumns: [ingredients.tenantId, ingredients.id] }),
  index("ingredient_movements_history").on(table.tenantId, table.createdAt),
  check("ingredient_movement_valid", sql`${table.quantity} > 0 and (
    (${table.kind} = 'purchase' and ${table.costCents} is not null and ${table.costCents} >= 0)
    or (${table.kind} in ('consumption', 'waste') and ${table.costCents} is null))`),
]);

export const recipes = pgTable("recipes", {
  tenantId: uuid().notNull(),
  productId: uuid().notNull(),
  portions: integer().notNull(),
}, (table) => [
  primaryKey({ columns: [table.tenantId, table.productId] }),
  foreignKey({ columns: [table.tenantId, table.productId], foreignColumns: [products.tenantId, products.id] }).onDelete("cascade"),
  check("recipe_portions_positive", sql`${table.portions} > 0`),
]);

export const recipeIngredients = pgTable("recipe_ingredients", {
  tenantId: uuid().notNull(),
  productId: uuid().notNull(),
  ingredientId: uuid().notNull(),
  quantity: integer().notNull(),
}, (table) => [
  primaryKey({ columns: [table.tenantId, table.productId, table.ingredientId] }),
  foreignKey({ columns: [table.tenantId, table.productId], foreignColumns: [recipes.tenantId, recipes.productId] }).onDelete("cascade"),
  foreignKey({ columns: [table.tenantId, table.ingredientId], foreignColumns: [ingredients.tenantId, ingredients.id] }),
  check("recipe_ingredient_quantity_positive", sql`${table.quantity} > 0`),
]);

export const orderIngredientUsage = pgTable("order_ingredient_usage", {
  tenantId: uuid().notNull(),
  orderId: uuid().notNull(),
  ingredientId: uuid().notNull(),
  quantity: bigint({ mode: "number" }).notNull(),
  consumedAt: timestamp({ withTimezone: true }),
}, (table) => [
  primaryKey({ columns: [table.tenantId, table.orderId, table.ingredientId] }),
  foreignKey({ columns: [table.tenantId, table.orderId], foreignColumns: [orders.tenantId, orders.id] }),
  foreignKey({ columns: [table.tenantId, table.ingredientId], foreignColumns: [ingredients.tenantId, ingredients.id] }),
  check("order_ingredient_quantity_positive", sql`${table.quantity} > 0`),
]);

export const consumers = pgTable("consumers", {
  id: uuid().primaryKey().defaultRandom(),
  tenantId: uuid().notNull().references(() => tenants.id),
  email: text().notNull(),
  name: text().notNull(),
  phone: text(),
  passwordHash: text().notNull(),
  recoveryHash: text().notNull(),
  whatsappOptIn: boolean().notNull().default(false),
}, (table) => [
  unique("consumer_tenant_email").on(table.tenantId, table.email),
  unique("consumer_tenant_id").on(table.tenantId, table.id),
]);

export const consumerSessions = pgTable("consumer_sessions", {
  tokenHash: text().primaryKey(),
  tenantId: uuid().notNull(),
  consumerId: uuid().notNull(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
}, (table) => [
  foreignKey({ columns: [table.tenantId, table.consumerId], foreignColumns: [consumers.tenantId, consumers.id] }).onDelete("cascade"),
  index("consumer_sessions_owner").on(table.tenantId, table.consumerId),
]);

export const consumerAddresses = pgTable("consumer_addresses", {
  id: uuid().primaryKey().defaultRandom(),
  tenantId: uuid().notNull(),
  consumerId: uuid().notNull(),
  label: text().notNull(),
  cep: text().notNull(),
  street: text().notNull(),
  number: text().notNull(),
  complement: text().notNull(),
  neighborhood: text().notNull(),
  city: text().notNull(),
  state: text().notNull(),
  reference: text().notNull(),
}, (table) => [
  foreignKey({ columns: [table.tenantId, table.consumerId], foreignColumns: [consumers.tenantId, consumers.id] }).onDelete("cascade"),
  index("consumer_addresses_owner").on(table.tenantId, table.consumerId),
]);

export const consumerFavorites = pgTable("consumer_favorites", {
  tenantId: uuid().notNull(),
  consumerId: uuid().notNull(),
  productId: uuid().notNull(),
}, (table) => [
  primaryKey({ columns: [table.tenantId, table.consumerId, table.productId] }),
  foreignKey({ columns: [table.tenantId, table.consumerId], foreignColumns: [consumers.tenantId, consumers.id] }).onDelete("cascade"),
  foreignKey({ columns: [table.tenantId, table.productId], foreignColumns: [products.tenantId, products.id] }),
]);

export const consumerOrders = pgTable("consumer_orders", {
  tenantId: uuid().notNull(),
  consumerId: uuid().notNull(),
  orderId: uuid().primaryKey(),
}, (table) => [
  foreignKey({ columns: [table.tenantId, table.consumerId], foreignColumns: [consumers.tenantId, consumers.id] }).onDelete("cascade"),
  foreignKey({ columns: [table.tenantId, table.orderId], foreignColumns: [orders.tenantId, orders.id] }),
  index("consumer_orders_owner").on(table.tenantId, table.consumerId),
]);
