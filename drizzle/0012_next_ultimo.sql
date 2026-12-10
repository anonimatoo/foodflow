CREATE TABLE "billing_accounts" (
	"tenant_id" uuid PRIMARY KEY NOT NULL,
	"plan_key" text NOT NULL,
	"state" text NOT NULL,
	"trial_until" timestamp with time zone,
	"override_kind" text,
	"override_amount" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "billing_account_state_valid" CHECK ("billing_accounts"."state" in ('trial', 'active', 'past_due', 'cancelled')),
	CONSTRAINT "billing_account_override_valid" CHECK (("billing_accounts"."override_kind" is null and "billing_accounts"."override_amount" is null) or
    ("billing_accounts"."override_kind" is not null and "billing_accounts"."override_amount" is not null and "billing_accounts"."override_amount" >= 0 and
    ("billing_accounts"."override_kind" = 'fixed' or ("billing_accounts"."override_kind" = 'percent' and "billing_accounts"."override_amount" < 10000))))
);
--> statement-breakpoint
CREATE TABLE "billing_plans" (
	"key" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"monthly_cents" integer NOT NULL,
	"order_fee_cents" integer NOT NULL,
	"trial_days" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "billing_plan_amounts_valid" CHECK ("billing_plans"."monthly_cents" >= 0 and "billing_plans"."order_fee_cents" >= 0 and "billing_plans"."trial_days" between 0 and 365)
);
--> statement-breakpoint
CREATE TABLE "checkout_coupons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"kind" text NOT NULL,
	"amount" integer NOT NULL,
	"minimum_cents" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"max_uses" integer,
	"expires_at" timestamp with time zone,
	CONSTRAINT "checkout_coupon_tenant_code" UNIQUE("tenant_id","code"),
	CONSTRAINT "checkout_coupon_tenant_id" UNIQUE("tenant_id","id"),
	CONSTRAINT "checkout_coupon_terms_valid" CHECK ("checkout_coupons"."amount" > 0 and "checkout_coupons"."minimum_cents" >= 0
    and ("checkout_coupons"."max_uses" is null or "checkout_coupons"."max_uses" > 0)
    and ("checkout_coupons"."kind" = 'fixed' or ("checkout_coupons"."kind" = 'percent' and "checkout_coupons"."amount" < 10000)))
);
--> statement-breakpoint
CREATE TABLE "coupon_redemptions" (
	"tenant_id" uuid NOT NULL,
	"order_id" uuid PRIMARY KEY NOT NULL,
	"coupon_id" uuid NOT NULL,
	"discount_cents" bigint NOT NULL,
	CONSTRAINT "coupon_positive_redemption" CHECK ("coupon_redemptions"."discount_cents" > 0)
);
--> statement-breakpoint
CREATE TABLE "financial_audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid,
	"actor_id" uuid,
	"action" text NOT NULL,
	"reference" text,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "order_payments" ADD COLUMN "provider_fee_cents" bigint;--> statement-breakpoint
ALTER TABLE "order_payments" ADD COLUMN "provider_net_cents" bigint;--> statement-breakpoint
ALTER TABLE "order_payments" ADD COLUMN "confirmed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tenant_settings" ADD COLUMN "business_address" text;--> statement-breakpoint
ALTER TABLE "tenant_settings" ADD COLUMN "cancellation_policy" text;--> statement-breakpoint
ALTER TABLE "tenant_settings" ADD COLUMN "max_installments" integer DEFAULT 12 NOT NULL;--> statement-breakpoint
ALTER TABLE "billing_accounts" ADD CONSTRAINT "billing_accounts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing_accounts" ADD CONSTRAINT "billing_accounts_plan_key_billing_plans_key_fk" FOREIGN KEY ("plan_key") REFERENCES "public"."billing_plans"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkout_coupons" ADD CONSTRAINT "checkout_coupons_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_tenant_id_order_id_orders_tenant_id_id_fk" FOREIGN KEY ("tenant_id","order_id") REFERENCES "public"."orders"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_tenant_id_coupon_id_checkout_coupons_tenant_id_id_fk" FOREIGN KEY ("tenant_id","coupon_id") REFERENCES "public"."checkout_coupons"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_audit" ADD CONSTRAINT "financial_audit_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_audit" ADD CONSTRAINT "financial_audit_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "coupon_redemptions_by_coupon" ON "coupon_redemptions" USING btree ("tenant_id","coupon_id");--> statement-breakpoint
CREATE INDEX "financial_audit_tenant_time" ON "financial_audit" USING btree ("tenant_id","occurred_at");--> statement-breakpoint
ALTER TABLE "tenant_settings" ADD CONSTRAINT "tenant_installments_range" CHECK ("tenant_settings"."max_installments" between 1 and 12);--> statement-breakpoint
INSERT INTO "billing_plans" ("key", "name", "monthly_cents", "order_fee_cents")
VALUES ('start', 'Start', 1990, 200), ('growth', 'Growth', 5990, 50),
       ('pro', 'Pro', 14990, 15), ('unlimited', 'Unlimited', 24990, 0);
