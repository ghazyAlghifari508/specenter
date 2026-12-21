CREATE TABLE "task_artifacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" text NOT NULL,
	"plan_revision" text NOT NULL,
	"plan_write_revision" integer DEFAULT 0 NOT NULL,
	"progress_revision" text NOT NULL,
	"progress_write_revision" integer DEFAULT 0 NOT NULL,
	"layout_revision" integer DEFAULT 0 NOT NULL,
	"next_display_number" integer DEFAULT 1 NOT NULL,
	"tasks" jsonb NOT NULL,
	"phases" jsonb NOT NULL,
	"kanban_order" jsonb NOT NULL,
	"positions" jsonb NOT NULL,
	"viewport" jsonb NOT NULL,
	"viewport_initialized" boolean DEFAULT false NOT NULL,
	"active_view" text DEFAULT 'phases' NOT NULL,
	"selected_task_id" text,
	"source_references" jsonb NOT NULL,
	"review_acknowledged_revision" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_artifacts_plan_write_revision_valid" CHECK ("task_artifacts"."plan_write_revision" >= 0),
	CONSTRAINT "task_artifacts_progress_write_revision_valid" CHECK ("task_artifacts"."progress_write_revision" >= 0),
	CONSTRAINT "task_artifacts_layout_revision_valid" CHECK ("task_artifacts"."layout_revision" >= 0),
	CONSTRAINT "task_artifacts_next_display_number_valid" CHECK ("task_artifacts"."next_display_number" >= 1),
	CONSTRAINT "task_artifacts_active_view_valid" CHECK ("task_artifacts"."active_view" in ('phases', 'canvas', 'kanban'))
);
--> statement-breakpoint
CREATE TABLE "task_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" text NOT NULL,
	"artifact_id" uuid NOT NULL,
	"sequence" integer NOT NULL,
	"plan_revision" text NOT NULL,
	"tasks" jsonb NOT NULL,
	"phases" jsonb NOT NULL,
	"positions" jsonb NOT NULL,
	"source_references" jsonb NOT NULL,
	"source" text NOT NULL,
	"title" text NOT NULL,
	"operation_id" uuid,
	"proposal_id" text,
	"restored_from_version_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_versions_sequence_valid" CHECK ("task_versions"."sequence" >= 1),
	CONSTRAINT "task_versions_source_valid" CHECK ("task_versions"."source" in ('generated', 'manual', 'ai-assisted', 'restored'))
);
--> statement-breakpoint
ALTER TABLE "task_artifacts" ADD CONSTRAINT "task_artifacts_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_versions" ADD CONSTRAINT "task_versions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_versions" ADD CONSTRAINT "task_versions_artifact_id_task_artifacts_id_fk" FOREIGN KEY ("artifact_id") REFERENCES "public"."task_artifacts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_versions" ADD CONSTRAINT "task_versions_operation_id_execution_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."execution_operations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_task_artifacts_project_id" ON "task_artifacts" USING btree ("project_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_task_versions_artifact_sequence" ON "task_versions" USING btree ("artifact_id","sequence");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_task_versions_operation_id" ON "task_versions" USING btree ("operation_id") WHERE "task_versions"."operation_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_task_versions_artifact_proposal" ON "task_versions" USING btree ("artifact_id","proposal_id") WHERE "task_versions"."proposal_id" is not null;--> statement-breakpoint
CREATE INDEX "ix_task_versions_project_created" ON "task_versions" USING btree ("project_id","created_at");