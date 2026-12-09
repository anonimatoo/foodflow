import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, index, integer, pgEnum, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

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

export const products = pgTable("products", {
  id: uuid().primaryKey().defaultRandom(),
  tenantId: uuid().notNull().references(() => tenants.id, { onDelete: "cascade" }),
  name: text().notNull(),
  description: text().notNull(),
  priceCents: integer().notNull(),
  imageUrl: text(),
}, (table) => [
  index("product_tenant_idx").on(table.tenantId),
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
}, (table) => [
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
}, (table) => [
  check("tenant_brand_color_hex", sql`${table.brandColor} ~ '^#[0-9A-Fa-f]{6}$'`),
  check("tenant_whatsapp_brazil", sql`${table.whatsapp} ~ '^55[1-9][1-9][0-9]{8,9}$'`),
]);

export const paymentIntegrations = pgTable("payment_integrations", {
  tenantId: uuid().notNull().references(() => tenants.id, { onDelete: "cascade" }),
  environment: text().notNull(),
  providerSellerId: text().notNull(),
  encryptedTokens: text().notNull(),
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
