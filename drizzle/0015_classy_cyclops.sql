ALTER TABLE "message_budgets" ADD COLUMN "daily_limit" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "message_reservations" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
CREATE INDEX "messages_by_billing_day" ON "message_reservations" USING btree ("tenant_id","created_at");--> statement-breakpoint
ALTER TABLE "message_budgets" ADD CONSTRAINT "message_budget_daily_range" CHECK ("message_budgets"."daily_limit" between 0 and 5000);