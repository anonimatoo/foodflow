CREATE TABLE "pricing_recommendations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"projected_order_count" integer NOT NULL,
	"plan_key" text NOT NULL,
	"plan_name" text NOT NULL,
	"projected_monthly_cents" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "billing_accounts" ADD COLUMN "recurring_snapshot_cents" integer;--> statement-breakpoint
ALTER TABLE "billing_accounts" ADD COLUMN "cycle_months" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "billing_plans" ADD COLUMN "annual_cents" integer;--> statement-breakpoint
ALTER TABLE "pricing_recommendations" ADD CONSTRAINT "pricing_recommendations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pricing_recommendations" ADD CONSTRAINT "pricing_recommendations_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pricing_recommendations" ADD CONSTRAINT "pricing_recommendations_plan_key_billing_plans_key_fk" FOREIGN KEY ("plan_key") REFERENCES "public"."billing_plans"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pricing_history_tenant_time" ON "pricing_recommendations" USING btree ("tenant_id","created_at");--> statement-breakpoint
ALTER TABLE "billing_accounts" ADD CONSTRAINT "billing_account_cycle_valid" CHECK ("billing_accounts"."cycle_months" in (1, 12) and ("billing_accounts"."recurring_snapshot_cents" is null or "billing_accounts"."recurring_snapshot_cents" > 0));--> statement-breakpoint
ALTER TABLE "billing_plans" ADD CONSTRAINT "billing_plan_annual_valid" CHECK ("billing_plans"."annual_cents" > 0);