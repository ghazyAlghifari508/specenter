ALTER TABLE "execution_operations" ADD COLUMN "execution_owner" text;--> statement-breakpoint
ALTER TABLE "execution_operations" ADD COLUMN "execution_generation" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "execution_operations" ADD COLUMN "lease_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "execution_operations" ADD COLUMN "last_heartbeat_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "execution_operations" ADD COLUMN "dispatch_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "execution_operations" ADD COLUMN "last_dispatch_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "execution_operations" ADD COLUMN "recovery_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "execution_operations" ADD COLUMN "last_recovery_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "execution_operations" ADD COLUMN "interruption_reason" text;--> statement-breakpoint
CREATE INDEX "ix_execution_operations_recovery_candidates" ON "execution_operations" USING btree ("started_at") WHERE "execution_operations"."status" in ('running', 'cancellation_requested');--> statement-breakpoint
CREATE INDEX "ix_execution_operations_dispatch_candidates" ON "execution_operations" USING btree ("created_at") WHERE "execution_operations"."status" = 'queued';--> statement-breakpoint
ALTER TABLE "execution_operations" ADD CONSTRAINT "execution_operations_reliability_counters_valid" CHECK ("execution_operations"."execution_generation" >= 0 and "execution_operations"."dispatch_attempts" >= 0 and "execution_operations"."recovery_attempts" >= 0);--> statement-breakpoint
ALTER TABLE "execution_operations" ADD CONSTRAINT "execution_operations_execution_ownership_coherent" CHECK (("execution_operations"."execution_owner" is null) = ("execution_operations"."lease_expires_at" is null) and ("execution_operations"."status" not in ('succeeded', 'failed', 'cancelled') or "execution_operations"."execution_owner" is null));