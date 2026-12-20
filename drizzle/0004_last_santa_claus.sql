CREATE TABLE "execution_operation_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"operation_id" uuid NOT NULL,
	"attempt_number" integer NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"model_id" text NOT NULL,
	"provider_request_id" text,
	"input_tokens" integer,
	"output_tokens" integer,
	"total_tokens" integer,
	"cached_input_tokens" integer,
	"reasoning_tokens" integer,
	"usage_status" text DEFAULT 'missing' NOT NULL,
	"error_code" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"duration_ms" integer,
	CONSTRAINT "execution_operation_attempts_number_valid" CHECK ("execution_operation_attempts"."attempt_number" >= 1),
	CONSTRAINT "execution_operation_attempts_status_valid" CHECK ("execution_operation_attempts"."status" in ('running', 'succeeded', 'failed', 'cancelled', 'timed_out', 'invalid_output')),
	CONSTRAINT "execution_operation_attempts_usage_status_valid" CHECK ("execution_operation_attempts"."usage_status" in ('reported', 'partial', 'missing', 'unknown')),
	CONSTRAINT "execution_operation_attempts_tokens_non_negative" CHECK (("execution_operation_attempts"."input_tokens" is null or "execution_operation_attempts"."input_tokens" >= 0) and ("execution_operation_attempts"."output_tokens" is null or "execution_operation_attempts"."output_tokens" >= 0) and ("execution_operation_attempts"."total_tokens" is null or "execution_operation_attempts"."total_tokens" >= 0) and ("execution_operation_attempts"."cached_input_tokens" is null or "execution_operation_attempts"."cached_input_tokens" >= 0) and ("execution_operation_attempts"."reasoning_tokens" is null or "execution_operation_attempts"."reasoning_tokens" >= 0)),
	CONSTRAINT "execution_operation_attempts_duration_valid" CHECK ("execution_operation_attempts"."duration_ms" is null or "execution_operation_attempts"."duration_ms" >= 0)
);
--> statement-breakpoint
CREATE TABLE "execution_operations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"project_id" text,
	"operation_type" text NOT NULL,
	"execution_mode" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"model_id" text NOT NULL,
	"provider" text DEFAULT '9router' NOT NULL,
	"request_fingerprint" text NOT NULL,
	"source_revisions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"worker_job_id" text,
	"result" jsonb,
	"error_code" text,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	CONSTRAINT "execution_operations_status_valid" CHECK ("execution_operations"."status" in ('queued', 'running', 'succeeded', 'failed', 'cancellation_requested', 'cancelled')),
	CONSTRAINT "execution_operations_execution_mode_valid" CHECK ("execution_operations"."execution_mode" in ('interactive', 'worker')),
	CONSTRAINT "execution_operations_attempt_count_valid" CHECK ("execution_operations"."attempt_count" >= 0),
	CONSTRAINT "execution_operations_completion_coherent" CHECK (("execution_operations"."status" in ('succeeded', 'failed', 'cancelled') and "execution_operations"."completed_at" is not null) or ("execution_operations"."status" in ('queued', 'running', 'cancellation_requested') and "execution_operations"."completed_at" is null)),
	CONSTRAINT "execution_operations_cancelled_at_coherent" CHECK ("execution_operations"."cancelled_at" is null or "execution_operations"."status" = 'cancelled')
);
--> statement-breakpoint
CREATE TABLE "usage_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"operation_id" uuid NOT NULL,
	"attempt_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"project_id" text,
	"operation_type" text NOT NULL,
	"provider" text DEFAULT '9router' NOT NULL,
	"model_id" text NOT NULL,
	"outcome" text NOT NULL,
	"input_tokens" integer,
	"output_tokens" integer,
	"total_tokens" integer,
	"cached_input_tokens" integer,
	"reasoning_tokens" integer,
	"usage_status" text NOT NULL,
	"is_estimated" boolean DEFAULT false NOT NULL,
	"duration_ms" integer,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usage_records_outcome_valid" CHECK ("usage_records"."outcome" in ('succeeded', 'failed', 'cancelled', 'timed_out', 'invalid_output')),
	CONSTRAINT "usage_records_usage_status_valid" CHECK ("usage_records"."usage_status" in ('reported', 'partial', 'missing', 'unknown')),
	CONSTRAINT "usage_records_tokens_non_negative" CHECK (("usage_records"."input_tokens" is null or "usage_records"."input_tokens" >= 0) and ("usage_records"."output_tokens" is null or "usage_records"."output_tokens" >= 0) and ("usage_records"."total_tokens" is null or "usage_records"."total_tokens" >= 0) and ("usage_records"."cached_input_tokens" is null or "usage_records"."cached_input_tokens" >= 0) and ("usage_records"."reasoning_tokens" is null or "usage_records"."reasoning_tokens" >= 0)),
	CONSTRAINT "usage_records_duration_valid" CHECK ("usage_records"."duration_ms" is null or "usage_records"."duration_ms" >= 0)
);
--> statement-breakpoint
ALTER TABLE "execution_operation_attempts" ADD CONSTRAINT "execution_operation_attempts_operation_id_execution_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."execution_operations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "execution_operations" ADD CONSTRAINT "execution_operations_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "execution_operations" ADD CONSTRAINT "execution_operations_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_records" ADD CONSTRAINT "usage_records_operation_id_execution_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."execution_operations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_records" ADD CONSTRAINT "usage_records_attempt_id_execution_operation_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."execution_operation_attempts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_records" ADD CONSTRAINT "usage_records_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_records" ADD CONSTRAINT "usage_records_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_execution_operation_attempts_operation_attempt" ON "execution_operation_attempts" USING btree ("operation_id","attempt_number");--> statement-breakpoint
CREATE INDEX "ix_execution_operation_attempts_operation_id" ON "execution_operation_attempts" USING btree ("operation_id");--> statement-breakpoint
CREATE INDEX "ix_execution_operations_account_created" ON "execution_operations" USING btree ("account_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_execution_operations_project_id" ON "execution_operations" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "ix_execution_operations_status" ON "execution_operations" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_usage_records_attempt_id" ON "usage_records" USING btree ("attempt_id");--> statement-breakpoint
CREATE INDEX "ix_usage_records_account_recorded" ON "usage_records" USING btree ("account_id","recorded_at");--> statement-breakpoint
CREATE INDEX "ix_usage_records_operation_id" ON "usage_records" USING btree ("operation_id");--> statement-breakpoint
CREATE INDEX "ix_usage_records_project_id" ON "usage_records" USING btree ("project_id");