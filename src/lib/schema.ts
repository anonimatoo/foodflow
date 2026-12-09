import { sql } from "drizzle-orm";
import { check, index, integer, pgEnum, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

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
