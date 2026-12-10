CREATE TABLE "menu_assets" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"public_id" text NOT NULL,
	"url" text NOT NULL,
	"thumbnail_url" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "menu_assets_publicId_unique" UNIQUE("public_id")
);
--> statement-breakpoint
ALTER TABLE "menu_assets" ADD CONSTRAINT "menu_assets_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "menu_asset_tenant_idx" ON "menu_assets" USING btree ("tenant_id","created_at");