CREATE TABLE "order_payments" (
	"tenant_id" uuid NOT NULL,
	"order_id" uuid PRIMARY KEY NOT NULL,
	"seller_id" text NOT NULL,
	"provider_payment_id" text,
	"pix_code" text,
	"provider_updated_at" timestamp with time zone,
	CONSTRAINT "order_payments_providerPaymentId_unique" UNIQUE("provider_payment_id")
);
--> statement-breakpoint
ALTER TABLE "order_payments" ADD CONSTRAINT "order_payments_tenant_id_order_id_orders_tenant_id_id_fk" FOREIGN KEY ("tenant_id","order_id") REFERENCES "public"."orders"("tenant_id","id") ON DELETE no action ON UPDATE no action;