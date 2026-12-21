CREATE TABLE "design_artifacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" text NOT NULL,
	"version_id" text NOT NULL,
	"content_revision" text NOT NULL,
	"write_revision" integer DEFAULT 0 NOT NULL,
	"layout_revision" integer DEFAULT 0 NOT NULL,
	"design_direction" jsonb NOT NULL,
	"source_references" jsonb NOT NULL,
	"screens" jsonb NOT NULL,
	"layout" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "design_artifacts_write_revision_valid" CHECK ("design_artifacts"."write_revision" >= 0),
	CONSTRAINT "design_artifacts_layout_revision_valid" CHECK ("design_artifacts"."layout_revision" >= 0)
);
--> statement-breakpoint
CREATE TABLE "design_directions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" text NOT NULL,
	"direction" jsonb NOT NULL,
	"revision" text NOT NULL,
	"write_revision" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "design_directions_write_revision_valid" CHECK ("design_directions"."write_revision" >= 0)
);
--> statement-breakpoint
CREATE TABLE "design_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" text NOT NULL,
	"artifact_id" uuid NOT NULL,
	"sequence" integer NOT NULL,
	"version_id" text NOT NULL,
	"content_revision" text NOT NULL,
	"screens" jsonb NOT NULL,
	"design_direction" jsonb NOT NULL,
	"source_references" jsonb NOT NULL,
	"source" text NOT NULL,
	"title" text NOT NULL,
	"restored_from_version_id" uuid,
	"operation_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "design_versions_sequence_valid" CHECK ("design_versions"."sequence" >= 1),
	CONSTRAINT "design_versions_source_valid" CHECK ("design_versions"."source" in ('generated', 'manual', 'ai-assisted', 'restored'))
);
--> statement-breakpoint
ALTER TABLE "design_artifacts" ADD CONSTRAINT "design_artifacts_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design_directions" ADD CONSTRAINT "design_directions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design_versions" ADD CONSTRAINT "design_versions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design_versions" ADD CONSTRAINT "design_versions_artifact_id_design_artifacts_id_fk" FOREIGN KEY ("artifact_id") REFERENCES "public"."design_artifacts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design_versions" ADD CONSTRAINT "design_versions_operation_id_execution_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."execution_operations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_design_artifacts_project_id" ON "design_artifacts" USING btree ("project_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_design_directions_project_id" ON "design_directions" USING btree ("project_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_design_versions_artifact_sequence" ON "design_versions" USING btree ("artifact_id","sequence");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_design_versions_operation_id" ON "design_versions" USING btree ("operation_id") WHERE "design_versions"."operation_id" is not null;--> statement-breakpoint
CREATE INDEX "ix_design_versions_project_created" ON "design_versions" USING btree ("project_id","created_at");