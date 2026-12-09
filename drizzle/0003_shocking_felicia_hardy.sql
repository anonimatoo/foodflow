ALTER TABLE "order_items" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "image_url" text;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "notes" text;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "list_price_cents" integer;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "checkout" jsonb;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "delivery_fee_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "discount_cents" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "total_cents" bigint;--> statement-breakpoint
ALTER TABLE "tenant_settings" ADD COLUMN "preparation_minutes" integer;--> statement-breakpoint
ALTER TABLE "tenant_settings" ADD COLUMN "delivery_fee_cents" integer;--> statement-breakpoint
ALTER TABLE "tenant_settings" ADD COLUMN "minimum_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant_settings" ADD COLUMN "service_hours" jsonb;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "order_total_consistent" CHECK ("orders"."delivery_fee_cents" >= 0 and "orders"."discount_cents" >= 0
    and ("orders"."total_cents" is null or ("orders"."total_cents" > 0 and "orders"."total_cents" = "orders"."subtotal_cents" + "orders"."delivery_fee_cents" - "orders"."discount_cents")));--> statement-breakpoint
ALTER TABLE "tenant_settings" ADD CONSTRAINT "restaurant_delivery_rules" CHECK ("tenant_settings"."minimum_cents" >= 0 and "tenant_settings"."delivery_fee_cents" >= 0 and "tenant_settings"."preparation_minutes" between 1 and 720);