ALTER TABLE "order_payments" ADD COLUMN "method" text DEFAULT 'pix' NOT NULL;--> statement-breakpoint
ALTER TABLE "payment_integrations" ADD COLUMN "public_key" text;--> statement-breakpoint
ALTER TABLE "order_payments" ADD CONSTRAINT "order_payment_method" CHECK ("order_payments"."method" in ('pix', 'card'));