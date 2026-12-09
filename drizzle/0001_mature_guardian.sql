CREATE TYPE "public"."financial_state" AS ENUM('awaiting_payment', 'processing', 'approved', 'refused', 'expired', 'cancelled', 'partially_refunded', 'refunded', 'disputed');--> statement-breakpoint
CREATE TYPE "public"."operational_state" AS ENUM('draft', 'received', 'awaiting_payment', 'confirmed', 'preparing', 'ready', 'awaiting_pickup', 'out_for_delivery', 'delivered', 'completed', 'cancelled');--> statement-breakpoint
CREATE TABLE "order_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"product_name" text NOT NULL,
	"unit_price_cents" integer NOT NULL,
	"quantity" integer NOT NULL,
	CONSTRAINT "order_product_unique" UNIQUE("order_id","product_id"),
	CONSTRAINT "order_unit_price_positive" CHECK ("order_items"."unit_price_cents" > 0),
	CONSTRAINT "order_item_quantity_valid" CHECK ("order_items"."quantity" between 1 and 20)
);
--> statement-breakpoint
CREATE TABLE "order_sequences" (
	"tenant_id" uuid PRIMARY KEY NOT NULL,
	"last_number" integer NOT NULL,
	CONSTRAINT "order_sequence_positive" CHECK ("order_sequences"."last_number" > 0)
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"idempotency_key" uuid NOT NULL,
	"request_hash" text NOT NULL,
	"subtotal_cents" bigint NOT NULL,
	"financial_status" "financial_state" DEFAULT 'awaiting_payment' NOT NULL,
	"operational_status" "operational_state" DEFAULT 'awaiting_payment' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "order_tenant_id_unique" UNIQUE("tenant_id","id"),
	CONSTRAINT "order_tenant_number_unique" UNIQUE("tenant_id","number"),
	CONSTRAINT "order_tenant_request_unique" UNIQUE("tenant_id","idempotency_key"),
	CONSTRAINT "order_subtotal_positive" CHECK ("orders"."subtotal_cents" > 0),
	CONSTRAINT "order_expiry_after_creation" CHECK ("orders"."expires_at" > "orders"."created_at")
);
--> statement-breakpoint
CREATE TABLE "payment_integrations" (
	"tenant_id" uuid NOT NULL,
	"environment" text NOT NULL,
	"provider_seller_id" text NOT NULL,
	"encrypted_tokens" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_integrations_tenant_id_environment_pk" PRIMARY KEY("tenant_id","environment"),
	CONSTRAINT "payment_environment_known" CHECK ("payment_integrations"."environment" in ('sandbox', 'production'))
);
--> statement-breakpoint
CREATE TABLE "payment_oauth_states" (
	"state_hash" text PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	CONSTRAINT "payment_oauth_pending_tenant" UNIQUE("tenant_id")
);
--> statement-breakpoint
CREATE TABLE "tenant_settings" (
	"tenant_id" uuid PRIMARY KEY NOT NULL,
	"logo_url" text,
	"banner_url" text,
	"brand_color" text DEFAULT '#047857' NOT NULL,
	"whatsapp" text,
	CONSTRAINT "tenant_brand_color_hex" CHECK ("tenant_settings"."brand_color" ~ '^#[0-9A-Fa-f]{6}$'),
	CONSTRAINT "tenant_whatsapp_brazil" CHECK ("tenant_settings"."whatsapp" ~ '^55[1-9][1-9][0-9]{8,9}$')
);
--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_tenant_id_order_id_orders_tenant_id_id_fk" FOREIGN KEY ("tenant_id","order_id") REFERENCES "public"."orders"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_tenant_id_product_id_products_tenant_id_id_fk" FOREIGN KEY ("tenant_id","product_id") REFERENCES "public"."products"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_sequences" ADD CONSTRAINT "order_sequences_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_integrations" ADD CONSTRAINT "payment_integrations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_oauth_states" ADD CONSTRAINT "payment_oauth_states_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_oauth_states" ADD CONSTRAINT "payment_oauth_states_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_settings" ADD CONSTRAINT "tenant_settings_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payment_oauth_expiry_idx" ON "payment_oauth_states" USING btree ("expires_at");