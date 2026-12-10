CREATE TABLE "ingredient_movements" (
	"tenant_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"ingredient_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"quantity" integer NOT NULL,
	"cost_cents" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ingredient_movements_tenant_id_request_id_pk" PRIMARY KEY("tenant_id","request_id"),
	CONSTRAINT "ingredient_movement_valid" CHECK ("ingredient_movements"."quantity" > 0 and (
    ("ingredient_movements"."kind" = 'purchase' and "ingredient_movements"."cost_cents" is not null and "ingredient_movements"."cost_cents" >= 0)
    or ("ingredient_movements"."kind" in ('consumption', 'waste') and "ingredient_movements"."cost_cents" is null)))
);
--> statement-breakpoint
CREATE TABLE "ingredients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"name" text NOT NULL,
	"unit" text NOT NULL,
	"balance" integer DEFAULT 0 NOT NULL,
	"minimum" integer DEFAULT 0 NOT NULL,
	"cost_cents" integer,
	"cost_quantity" integer,
	CONSTRAINT "ingredient_tenant_id" UNIQUE("tenant_id","id"),
	CONSTRAINT "ingredient_name_tenant" UNIQUE("tenant_id","name"),
	CONSTRAINT "ingredient_nonnegative" CHECK ("ingredients"."balance" >= 0 and "ingredients"."minimum" >= 0),
	CONSTRAINT "ingredient_unit_allowed" CHECK ("ingredients"."unit" in ('g', 'ml', 'un')),
	CONSTRAINT "ingredient_cost_complete" CHECK (("ingredients"."cost_cents" is null and "ingredients"."cost_quantity" is null)
    or ("ingredients"."cost_cents" is not null and "ingredients"."cost_cents" >= 0 and "ingredients"."cost_quantity" is not null and "ingredients"."cost_quantity" > 0))
);
--> statement-breakpoint
CREATE TABLE "recipe_ingredients" (
	"tenant_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"ingredient_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	CONSTRAINT "recipe_ingredients_tenant_id_product_id_ingredient_id_pk" PRIMARY KEY("tenant_id","product_id","ingredient_id"),
	CONSTRAINT "recipe_ingredient_quantity_positive" CHECK ("recipe_ingredients"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "recipes" (
	"tenant_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"portions" integer NOT NULL,
	CONSTRAINT "recipes_tenant_id_product_id_pk" PRIMARY KEY("tenant_id","product_id"),
	CONSTRAINT "recipe_portions_positive" CHECK ("recipes"."portions" > 0)
);
--> statement-breakpoint
ALTER TABLE "ingredient_movements" ADD CONSTRAINT "ingredient_movements_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingredient_movements" ADD CONSTRAINT "ingredient_movements_tenant_id_ingredient_id_ingredients_tenant_id_id_fk" FOREIGN KEY ("tenant_id","ingredient_id") REFERENCES "public"."ingredients"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingredients" ADD CONSTRAINT "ingredients_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_tenant_id_product_id_recipes_tenant_id_product_id_fk" FOREIGN KEY ("tenant_id","product_id") REFERENCES "public"."recipes"("tenant_id","product_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_tenant_id_ingredient_id_ingredients_tenant_id_id_fk" FOREIGN KEY ("tenant_id","ingredient_id") REFERENCES "public"."ingredients"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_tenant_id_product_id_products_tenant_id_id_fk" FOREIGN KEY ("tenant_id","product_id") REFERENCES "public"."products"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ingredient_movements_history" ON "ingredient_movements" USING btree ("tenant_id","created_at");