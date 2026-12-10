CREATE TABLE "consumer_addresses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"consumer_id" uuid NOT NULL,
	"label" text NOT NULL,
	"cep" text NOT NULL,
	"street" text NOT NULL,
	"number" text NOT NULL,
	"complement" text NOT NULL,
	"neighborhood" text NOT NULL,
	"city" text NOT NULL,
	"state" text NOT NULL,
	"reference" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "consumer_favorites" (
	"tenant_id" uuid NOT NULL,
	"consumer_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	CONSTRAINT "consumer_favorites_tenant_id_consumer_id_product_id_pk" PRIMARY KEY("tenant_id","consumer_id","product_id")
);
--> statement-breakpoint
CREATE TABLE "consumer_orders" (
	"tenant_id" uuid NOT NULL,
	"consumer_id" uuid NOT NULL,
	"order_id" uuid PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE "consumer_sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"consumer_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "consumers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"phone" text,
	"password_hash" text NOT NULL,
	"recovery_hash" text NOT NULL,
	"whatsapp_opt_in" boolean DEFAULT false NOT NULL,
	CONSTRAINT "consumer_tenant_email" UNIQUE("tenant_id","email"),
	CONSTRAINT "consumer_tenant_id" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "consumer_private" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "consumer_addresses" ADD CONSTRAINT "consumer_addresses_tenant_id_consumer_id_consumers_tenant_id_id_fk" FOREIGN KEY ("tenant_id","consumer_id") REFERENCES "public"."consumers"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consumer_favorites" ADD CONSTRAINT "consumer_favorites_tenant_id_consumer_id_consumers_tenant_id_id_fk" FOREIGN KEY ("tenant_id","consumer_id") REFERENCES "public"."consumers"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consumer_favorites" ADD CONSTRAINT "consumer_favorites_tenant_id_product_id_products_tenant_id_id_fk" FOREIGN KEY ("tenant_id","product_id") REFERENCES "public"."products"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consumer_orders" ADD CONSTRAINT "consumer_orders_tenant_id_consumer_id_consumers_tenant_id_id_fk" FOREIGN KEY ("tenant_id","consumer_id") REFERENCES "public"."consumers"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consumer_orders" ADD CONSTRAINT "consumer_orders_tenant_id_order_id_orders_tenant_id_id_fk" FOREIGN KEY ("tenant_id","order_id") REFERENCES "public"."orders"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consumer_sessions" ADD CONSTRAINT "consumer_sessions_tenant_id_consumer_id_consumers_tenant_id_id_fk" FOREIGN KEY ("tenant_id","consumer_id") REFERENCES "public"."consumers"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consumers" ADD CONSTRAINT "consumers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consumer_addresses_owner" ON "consumer_addresses" USING btree ("tenant_id","consumer_id");--> statement-breakpoint
CREATE INDEX "consumer_orders_owner" ON "consumer_orders" USING btree ("tenant_id","consumer_id");--> statement-breakpoint
CREATE INDEX "consumer_sessions_owner" ON "consumer_sessions" USING btree ("tenant_id","consumer_id");
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'foodflow_homolog_runtime') THEN
    GRANT SELECT, INSERT ON public.consumers, public.consumer_sessions, public.consumer_addresses,
      public.consumer_favorites, public.consumer_orders TO foodflow_homolog_runtime;
    GRANT UPDATE ON public.consumers, public.consumer_addresses TO foodflow_homolog_runtime;
    GRANT DELETE ON public.consumers, public.consumer_sessions, public.consumer_addresses,
      public.consumer_favorites TO foodflow_homolog_runtime;
  END IF;
END $$;
