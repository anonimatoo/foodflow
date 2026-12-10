ALTER TABLE "billing_accounts" ADD COLUMN "monthly_snapshot_cents" integer;--> statement-breakpoint
ALTER TABLE "billing_accounts" ADD COLUMN "order_fee_snapshot_cents" integer;