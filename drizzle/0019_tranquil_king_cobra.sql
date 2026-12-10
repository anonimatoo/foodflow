CREATE TABLE "platform_operating_costs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid NOT NULL,
	"description" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_operating_cost_positive" CHECK ("platform_operating_costs"."amount_cents" > 0)
);
--> statement-breakpoint
ALTER TABLE "platform_operating_costs" ADD CONSTRAINT "platform_operating_costs_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "platform_operating_cost_created" ON "platform_operating_costs" USING btree ("created_at");