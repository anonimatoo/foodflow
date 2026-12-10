ALTER TABLE "billing_accounts" DROP CONSTRAINT "billing_account_state_valid";--> statement-breakpoint
ALTER TABLE "billing_accounts" ADD COLUMN "provider_reference" uuid;--> statement-breakpoint
ALTER TABLE "billing_accounts" ADD COLUMN "provider_subscription_id" text;--> statement-breakpoint
ALTER TABLE "billing_accounts" ADD COLUMN "provider_checkout_url" text;--> statement-breakpoint
ALTER TABLE "billing_accounts" ADD COLUMN "provider_payer_email" text;--> statement-breakpoint
ALTER TABLE "billing_accounts" ADD COLUMN "charged_cents" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "billing_accounts" ADD CONSTRAINT "billing_accounts_providerReference_unique" UNIQUE("provider_reference");--> statement-breakpoint
ALTER TABLE "billing_accounts" ADD CONSTRAINT "billing_accounts_providerSubscriptionId_unique" UNIQUE("provider_subscription_id");--> statement-breakpoint
ALTER TABLE "billing_accounts" ADD CONSTRAINT "billing_account_state_valid" CHECK ("billing_accounts"."state" in ('trial', 'pending', 'active', 'past_due', 'cancelled'));