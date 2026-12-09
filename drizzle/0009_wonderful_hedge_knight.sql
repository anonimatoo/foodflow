CREATE TABLE "message_budgets" (
	"tenant_id" uuid PRIMARY KEY NOT NULL,
	"monthly_micros" bigint DEFAULT 0 NOT NULL,
	"allow_paid" boolean DEFAULT false NOT NULL,
	CONSTRAINT "message_budget_nonnegative" CHECK ("message_budgets"."monthly_micros" >= 0)
);
--> statement-breakpoint
CREATE TABLE "message_reservations" (
	"tenant_id" uuid NOT NULL,
	"event_hash" text NOT NULL,
	"billing_month" text NOT NULL,
	"micros" bigint NOT NULL,
	"state" text DEFAULT 'reserved' NOT NULL,
	CONSTRAINT "message_reservations_tenant_id_event_hash_pk" PRIMARY KEY("tenant_id","event_hash"),
	CONSTRAINT "message_reservation_valid" CHECK ("message_reservations"."micros" >= 0 and "message_reservations"."state" in ('reserved', 'consumed', 'released'))
);
--> statement-breakpoint
ALTER TABLE "message_budgets" ADD CONSTRAINT "message_budgets_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_reservations" ADD CONSTRAINT "message_reservations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "messages_by_billing_month" ON "message_reservations" USING btree ("tenant_id","billing_month");