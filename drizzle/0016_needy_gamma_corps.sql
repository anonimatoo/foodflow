ALTER TABLE "billing_accounts" ADD COLUMN "provider_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "billing_accounts" ADD COLUMN "reconcile_after" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "financial_audit" ADD COLUMN "amount_cents" bigint;--> statement-breakpoint
CREATE INDEX "billing_accounts_reconcile_idx" ON "billing_accounts" USING btree ("reconcile_after","tenant_id");