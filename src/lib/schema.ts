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
    shopName: string; legalName: string; cnpj: string; preparationMinutes: number; termsVersion: string; whatsappReminder?: boolean;
  }>(),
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
  bannerUrl: text(),
  brandColor: text().notNull().default("#047857"),
  whatsapp: text(),
  preparationMinutes: integer(),
  deliveryFeeCents: integer(),
  minimumCents: integer().notNull().default(0),
  serviceHours: jsonb().$type<{ days: number[]; opening: string; closing: string }>(),
}, (table) => [
  check("restaurant_delivery_rules", sql`${table.minimumCents} >= 0 and ${table.deliveryFeeCents} >= 0 and ${table.preparationMinutes} between 1 and 720`),
  check("tenant_brand_color_hex", sql`${table.brandColor} ~ '^#[0-9A-Fa-f]{6}$'`),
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

export const messageBudgets = pgTable("message_budgets", {
  tenantId: uuid().primaryKey().references(() => tenants.id, { onDelete: "cascade" }),
  monthlyMicros: bigint({ mode: "number" }).notNull().default(0),
  allowPaid: boolean().notNull().default(false),
}, (table) => [check("message_budget_nonnegative", sql`${table.monthlyMicros} >= 0`)]);

export const messageReservations = pgTable("message_reservations", {
  tenantId: uuid().notNull().references(() => tenants.id, { onDelete: "cascade" }),
  eventHash: text().notNull(),
  billingMonth: text().notNull(),
  micros: bigint({ mode: "number" }).notNull(),
  state: text().$type<"reserved" | "consumed" | "released">().notNull().default("reserved"),
}, (table) => [
  primaryKey({ columns: [table.tenantId, table.eventHash] }),
  index("messages_by_billing_month").on(table.tenantId, table.billingMonth),
  check("message_reservation_valid", sql`${table.micros} >= 0 and ${table.state} in ('reserved', 'consumed', 'released')`),
]);
