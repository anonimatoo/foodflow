CREATE TABLE "order_ingredient_usage" (
	"tenant_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"ingredient_id" uuid NOT NULL,
	"quantity" bigint NOT NULL,
	"consumed_at" timestamp with time zone,
	CONSTRAINT "order_ingredient_usage_tenant_id_order_id_ingredient_id_pk" PRIMARY KEY("tenant_id","order_id","ingredient_id"),
	CONSTRAINT "order_ingredient_quantity_positive" CHECK ("order_ingredient_usage"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "order_ingredient_usage" ADD CONSTRAINT "order_ingredient_usage_tenant_id_order_id_orders_tenant_id_id_fk" FOREIGN KEY ("tenant_id","order_id") REFERENCES "public"."orders"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_ingredient_usage" ADD CONSTRAINT "order_ingredient_usage_tenant_id_ingredient_id_ingredients_tenant_id_id_fk" FOREIGN KEY ("tenant_id","ingredient_id") REFERENCES "public"."ingredients"("tenant_id","id") ON DELETE no action ON UPDATE no action;