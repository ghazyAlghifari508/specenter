CREATE TABLE "account_restrictions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"reason" text NOT NULL,
	"starts_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ends_at" timestamp with time zone,
	"created_by_account_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	"closed_by_account_id" uuid,
	"close_reason" text,
	"revision" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "account_restrictions_kind_valid" CHECK ("account_restrictions"."kind" in ('suspended', 'banned')),
	CONSTRAINT "account_restrictions_status_valid" CHECK ("account_restrictions"."status" in ('active', 'restored', 'expired', 'superseded')),
	CONSTRAINT "account_restrictions_reason_present" CHECK (char_length("account_restrictions"."reason") between 3 and 200),
	CONSTRAINT "account_restrictions_expiry_valid" CHECK (("account_restrictions"."kind" = 'banned' and "account_restrictions"."ends_at" is null) or ("account_restrictions"."kind" = 'suspended' and "account_restrictions"."ends_at" is not null and "account_restrictions"."ends_at" > "account_restrictions"."starts_at")),
	CONSTRAINT "account_restrictions_closed_coherent" CHECK (("account_restrictions"."status" = 'active' and "account_restrictions"."closed_at" is null) or ("account_restrictions"."status" <> 'active' and "account_restrictions"."closed_at" is not null)),
	CONSTRAINT "account_restrictions_revision_valid" CHECK ("account_restrictions"."revision" >= 0)
);
--> statement-breakpoint
CREATE TABLE "admin_audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_account_id" uuid,
	"actor_type" text NOT NULL,
	"action_type" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"reason" text,
	"previous_state" jsonb,
	"resulting_state" jsonb,
	"outcome" text NOT NULL,
	"idempotency_key" text,
	"correlation_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_audit_actor_type_valid" CHECK ("admin_audit_events"."actor_type" in ('administrator', 'operator', 'system')),
	CONSTRAINT "admin_audit_outcome_valid" CHECK ("admin_audit_events"."outcome" in ('succeeded', 'rejected', 'failed', 'requires-review')),
	CONSTRAINT "admin_audit_actor_coherent" CHECK (("admin_audit_events"."actor_type" = 'administrator' and "admin_audit_events"."actor_account_id" is not null) or ("admin_audit_events"."actor_type" <> 'administrator'))
);
--> statement-breakpoint
CREATE TABLE "worker_health" (
	"worker_id" text PRIMARY KEY NOT NULL,
	"state" text DEFAULT 'starting' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_heartbeat_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_recovery_at" timestamp with time zone,
	"last_recovery_outcome" text,
	"stopped_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "worker_health_state_valid" CHECK ("worker_health"."state" in ('starting', 'ready', 'draining', 'stopped'))
);
--> statement-breakpoint
ALTER TABLE "account_restrictions" ADD CONSTRAINT "account_restrictions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_restrictions" ADD CONSTRAINT "account_restrictions_created_by_account_id_accounts_id_fk" FOREIGN KEY ("created_by_account_id") REFERENCES "public"."accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_restrictions" ADD CONSTRAINT "account_restrictions_closed_by_account_id_accounts_id_fk" FOREIGN KEY ("closed_by_account_id") REFERENCES "public"."accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_audit_events" ADD CONSTRAINT "admin_audit_events_actor_account_id_accounts_id_fk" FOREIGN KEY ("actor_account_id") REFERENCES "public"."accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_account_restrictions_active_account" ON "account_restrictions" USING btree ("account_id") WHERE status = 'active';--> statement-breakpoint
CREATE INDEX "ix_account_restrictions_account_created" ON "account_restrictions" USING btree ("account_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_account_restrictions_status_ends" ON "account_restrictions" USING btree ("status","ends_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_admin_audit_action_idempotency" ON "admin_audit_events" USING btree ("action_type","idempotency_key") WHERE idempotency_key is not null;--> statement-breakpoint
CREATE INDEX "ix_admin_audit_created" ON "admin_audit_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "ix_admin_audit_actor" ON "admin_audit_events" USING btree ("actor_account_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_admin_audit_action" ON "admin_audit_events" USING btree ("action_type","created_at");--> statement-breakpoint
CREATE INDEX "ix_admin_audit_target" ON "admin_audit_events" USING btree ("target_type","target_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_worker_health_heartbeat" ON "worker_health" USING btree ("last_heartbeat_at");