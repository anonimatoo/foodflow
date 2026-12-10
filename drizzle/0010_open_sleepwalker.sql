ALTER TABLE "order_payments" ADD COLUMN "reconcile_after" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "payment_integrations" ADD COLUMN "refresh_attempted_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "order_payment_reconcile_idx" ON "order_payments" USING btree ("reconcile_after","order_id");