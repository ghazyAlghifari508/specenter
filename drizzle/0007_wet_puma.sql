CREATE TABLE "ac_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" text NOT NULL,
	"revision" text NOT NULL,
	"write_revision" integer DEFAULT 0 NOT NULL,
	"criteria" jsonb NOT NULL,
	"document" jsonb,
	"source" jsonb,
	"next_display_number" integer DEFAULT 1 NOT NULL,
	"partial_generation" jsonb,
	"source_prd_revision" text,
	"source_meaningful_prd_revision" text,
	"source_feature_revision" text,
	"acknowledged_prd_revision" text,
	"affected_requirement_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ac_documents_write_revision_valid" CHECK ("ac_documents"."write_revision" >= 0),
	CONSTRAINT "ac_documents_next_display_number_valid" CHECK ("ac_documents"."next_display_number" >= 1)
);
--> statement-breakpoint
CREATE TABLE "ac_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" text NOT NULL,
	"ac_document_id" uuid NOT NULL,
	"sequence" integer NOT NULL,
	"revision" text NOT NULL,
	"criteria" jsonb NOT NULL,
	"document" jsonb,
	"source" text NOT NULL,
	"title" text NOT NULL,
	"source_prd_revision" text,
	"source_meaningful_prd_revision" text,
	"source_feature_revision" text,
	"next_display_number" integer,
	"restored_from_version_id" uuid,
	"operation_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ac_versions_sequence_valid" CHECK ("ac_versions"."sequence" >= 1),
	CONSTRAINT "ac_versions_source_valid" CHECK ("ac_versions"."source" in ('generated', 'manual', 'ai-assisted', 'restored'))
);
--> statement-breakpoint
CREATE TABLE "prd_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" text NOT NULL,
	"document_revision" text NOT NULL,
	"meaningful_revision" text NOT NULL,
	"write_revision" integer DEFAULT 0 NOT NULL,
	"content" jsonb NOT NULL,
	"section_mappings" jsonb NOT NULL,
	"acknowledged_context_revision" text,
	"source_discovery_revision" text NOT NULL,
	"source_stack_revision" text NOT NULL,
	"source_feature_revision" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prd_documents_write_revision_valid" CHECK ("prd_documents"."write_revision" >= 0)
);
--> statement-breakpoint
CREATE TABLE "prd_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" text NOT NULL,
	"document_id" uuid NOT NULL,
	"sequence" integer NOT NULL,
	"revision" text NOT NULL,
	"meaningful_revision" text NOT NULL,
	"content" jsonb NOT NULL,
	"section_mappings" jsonb NOT NULL,
	"source" text NOT NULL,
	"title" text NOT NULL,
	"restored_from_version_id" uuid,
	"operation_id" uuid,
	"source_discovery_revision" text,
	"source_stack_revision" text,
	"source_feature_revision" text,
	"acknowledged_context_revision" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prd_versions_sequence_valid" CHECK ("prd_versions"."sequence" >= 1),
	CONSTRAINT "prd_versions_source_valid" CHECK ("prd_versions"."source" in ('generated', 'manual', 'ai-assisted', 'restored'))
);
--> statement-breakpoint
ALTER TABLE "ac_documents" ADD CONSTRAINT "ac_documents_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ac_versions" ADD CONSTRAINT "ac_versions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ac_versions" ADD CONSTRAINT "ac_versions_ac_document_id_ac_documents_id_fk" FOREIGN KEY ("ac_document_id") REFERENCES "public"."ac_documents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ac_versions" ADD CONSTRAINT "ac_versions_operation_id_execution_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."execution_operations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prd_documents" ADD CONSTRAINT "prd_documents_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prd_versions" ADD CONSTRAINT "prd_versions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prd_versions" ADD CONSTRAINT "prd_versions_document_id_prd_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."prd_documents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prd_versions" ADD CONSTRAINT "prd_versions_operation_id_execution_operations_id_fk" FOREIGN KEY ("operation_id") REFERENCES "public"."execution_operations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_ac_documents_project_id" ON "ac_documents" USING btree ("project_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_ac_versions_document_sequence" ON "ac_versions" USING btree ("ac_document_id","sequence");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_ac_versions_operation_id" ON "ac_versions" USING btree ("operation_id") WHERE "ac_versions"."operation_id" is not null;--> statement-breakpoint
CREATE INDEX "ix_ac_versions_project_created" ON "ac_versions" USING btree ("project_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_prd_documents_project_id" ON "prd_documents" USING btree ("project_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_prd_versions_document_sequence" ON "prd_versions" USING btree ("document_id","sequence");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_prd_versions_operation_id" ON "prd_versions" USING btree ("operation_id") WHERE "prd_versions"."operation_id" is not null;--> statement-breakpoint
CREATE INDEX "ix_prd_versions_project_created" ON "prd_versions" USING btree ("project_id","created_at");