CREATE TABLE "meta_conversations" (
	"tenant_id" uuid NOT NULL,
	"peer_hash" text NOT NULL,
	"last_inbound_at" timestamp with time zone NOT NULL,
	"opted_out" boolean DEFAULT false NOT NULL,
	CONSTRAINT "meta_conversations_tenant_id_peer_hash_pk" PRIMARY KEY("tenant_id","peer_hash")
);
--> statement-breakpoint
ALTER TABLE "meta_conversations" ADD CONSTRAINT "meta_conversations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;