CREATE TABLE "catalog_import_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"digest" text NOT NULL,
	"source" text NOT NULL,
	"snapshots" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"withdrawn_at" timestamp with time zone,
	CONSTRAINT "catalog_import_content" UNIQUE("tenant_id","digest")
);
--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "import_withdrawn" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "catalog_import_batches" ADD CONSTRAINT "catalog_import_batches_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_import_batches" ADD CONSTRAINT "catalog_import_batches_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "catalog_import_history" ON "catalog_import_batches" USING btree ("tenant_id","created_at");--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "withdrawn_product_inactive" CHECK (not "products"."import_withdrawn" or not "products"."is_active");--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'foodflow_homolog_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON public.catalog_import_batches TO foodflow_homolog_runtime;
    GRANT UPDATE ON public.menu_categories TO foodflow_homolog_runtime;
  END IF;
END;
$$;
