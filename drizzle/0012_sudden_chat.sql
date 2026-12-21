CREATE TABLE "payment_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payment_order_id" uuid NOT NULL,
	"event_key" text NOT NULL,
	"provider_status" text NOT NULL,
	"internal_status" text NOT NULL,
	"outcome" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	CONSTRAINT "payment_events_outcome_valid" CHECK ("payment_events"."outcome" in ('applied', 'ignored', 'rejected', 'requires-review'))
);
--> statement-breakpoint
CREATE TABLE "payment_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"plan_id" text NOT NULL,
	"billing_interval" text NOT NULL,
	"purpose" text NOT NULL,
	"amount" integer NOT NULL,
	"currency" text NOT NULL,
	"provider" text DEFAULT 'midtrans' NOT NULL,
	"provider_order_id" text NOT NULL,
	"status" text DEFAULT 'created' NOT NULL,
	"snap_token" text,
	"snap_redirect_url" text,
	"expires_at" timestamp with time zone,
	"idempotency_key" text NOT NULL,
	"purchase_snapshot" jsonb NOT NULL,
	"activation_status" text DEFAULT 'pending' NOT NULL,
	"activation_note" text,
	"provider_status" text,
	"provider_verified_at" timestamp with time zone,
	"checkout_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"paid_at" timestamp with time zone,
	CONSTRAINT "payment_orders_plan_valid" CHECK (plan_id in ('free', 'starter', 'pro', 'max')),
	CONSTRAINT "payment_orders_interval_valid" CHECK ("payment_orders"."billing_interval" in ('monthly', 'yearly')),
	CONSTRAINT "payment_orders_purpose_valid" CHECK ("payment_orders"."purpose" in ('subscribe', 'upgrade', 'renew')),
	CONSTRAINT "payment_orders_amount_positive" CHECK ("payment_orders"."amount" > 0),
	CONSTRAINT "payment_orders_currency_valid" CHECK (char_length("payment_orders"."currency") between 3 and 8),
	CONSTRAINT "payment_orders_status_valid" CHECK ("payment_orders"."status" in ('created', 'pending', 'paid', 'failed', 'expired', 'refunded', 'partially_refunded', 'disputed')),
	CONSTRAINT "payment_orders_activation_status_valid" CHECK ("payment_orders"."activation_status" in ('not-required', 'pending', 'applied', 'requires-review')),
	CONSTRAINT "payment_orders_paid_at_coherent" CHECK (("payment_orders"."status" in ('paid', 'refunded', 'partially_refunded', 'disputed')) or "payment_orders"."paid_at" is null)
);
--> statement-breakpoint
CREATE TABLE "subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"plan_id" text DEFAULT 'free' NOT NULL,
	"status" text DEFAULT 'free' NOT NULL,
	"billing_interval" text,
	"period_start" timestamp with time zone,
	"period_end" timestamp with time zone,
	"cancel_at_period_end" boolean DEFAULT false NOT NULL,
	"scheduled_plan_id" text,
	"source_payment_order_id" uuid,
	"revision" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscriptions_plan_valid" CHECK (plan_id in ('free', 'starter', 'pro', 'max')),
	CONSTRAINT "subscriptions_status_valid" CHECK ("subscriptions"."status" in ('free', 'active', 'ending', 'expired')),
	CONSTRAINT "subscriptions_interval_valid" CHECK ("subscriptions"."billing_interval" is null or "subscriptions"."billing_interval" in ('monthly', 'yearly')),
	CONSTRAINT "subscriptions_scheduled_plan_valid" CHECK ("subscriptions"."scheduled_plan_id" is null or "subscriptions"."scheduled_plan_id" in ('free', 'starter', 'pro', 'max')),
	CONSTRAINT "subscriptions_period_coherent" CHECK (("subscriptions"."period_start" is null) = ("subscriptions"."period_end" is null) and ("subscriptions"."period_start" is null or "subscriptions"."period_end" > "subscriptions"."period_start")),
	CONSTRAINT "subscriptions_paid_period_present" CHECK (("subscriptions"."status" = 'free' and "subscriptions"."period_end" is null) or ("subscriptions"."status" in ('active', 'ending', 'expired') and "subscriptions"."period_end" is not null)),
	CONSTRAINT "subscriptions_revision_valid" CHECK ("subscriptions"."revision" >= 0)
);
--> statement-breakpoint
CREATE TABLE "usage_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"usage_period_id" uuid NOT NULL,
	"operation_id" uuid NOT NULL,
	"entry_type" text DEFAULT 'reserved' NOT NULL,
	"unit_amount" integer NOT NULL,
	"policy_version" text NOT NULL,
	"outcome" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"settled_at" timestamp with time zone,
	CONSTRAINT "usage_ledger_entry_type_valid" CHECK ("usage_ledger"."entry_type" in ('reserved', 'settled', 'released')),
	CONSTRAINT "usage_ledger_amount_non_negative" CHECK ("usage_ledger"."unit_amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "usage_periods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"period_start" timestamp with time zone NOT NULL,
	"period_end" timestamp with time zone NOT NULL,
	"policy_version" text NOT NULL,
	"allowance" integer,
	"reserved" integer DEFAULT 0 NOT NULL,
	"consumed" integer DEFAULT 0 NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usage_periods_range_valid" CHECK ("usage_periods"."period_end" > "usage_periods"."period_start"),
	CONSTRAINT "usage_periods_allowance_valid" CHECK ("usage_periods"."allowance" is null or "usage_periods"."allowance" >= 0),
	CONSTRAINT "usage_periods_totals_valid" CHECK ("usage_periods"."reserved" >= 0 and "usage_periods"."consumed" >= 0 and "usage_periods"."revision" >= 0)
);
--> statement-breakpoint
ALTER TABLE "payment_events" ADD CONSTRAINT "payment_events_payment_order_id_payment_orders_id_fk" FOREIGN KEY ("payment_order_id") REFERENCES "public"."payment_orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_orders" ADD CONSTRAINT "payment_orders_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_ledger" ADD CONSTRAINT "usage_ledger_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_ledger" ADD CONSTRAINT "usage_ledger_usage_period_id_usage_periods_id_fk" FOREIGN KEY ("usage_period_id") REFERENCES "public"."usage_periods"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_ledger" ADD CONSTRAINT "usage_ledger_operation_id_execution_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."execution_operations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_periods" ADD CONSTRAINT "usage_periods_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_payment_events_event_key" ON "payment_events" USING btree ("event_key");--> statement-breakpoint
CREATE INDEX "ix_payment_events_payment_order_id" ON "payment_events" USING btree ("payment_order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_payment_orders_provider_order_id" ON "payment_orders" USING btree ("provider_order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_payment_orders_account_idempotency" ON "payment_orders" USING btree ("account_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "ix_payment_orders_account_created" ON "payment_orders" USING btree ("account_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_payment_orders_status" ON "payment_orders" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_subscriptions_account_id" ON "subscriptions" USING btree ("account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_usage_ledger_operation_id" ON "usage_ledger" USING btree ("operation_id");--> statement-breakpoint
CREATE INDEX "ix_usage_ledger_account_created" ON "usage_ledger" USING btree ("account_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_usage_ledger_period" ON "usage_ledger" USING btree ("usage_period_id");--> statement-breakpoint
CREATE INDEX "ix_usage_ledger_open_reservations" ON "usage_ledger" USING btree ("created_at") WHERE "usage_ledger"."entry_type" = 'reserved';--> statement-breakpoint
CREATE UNIQUE INDEX "ux_usage_periods_account_period_start" ON "usage_periods" USING btree ("account_id","period_start");--> statement-breakpoint
CREATE INDEX "ix_usage_periods_account_end" ON "usage_periods" USING btree ("account_id","period_end");