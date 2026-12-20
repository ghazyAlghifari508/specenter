CREATE TABLE "projects" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"lifecycle" text DEFAULT 'active' NOT NULL,
	"planning_stage" text DEFAULT 'idea' NOT NULL,
	"is_draft" boolean DEFAULT false NOT NULL,
	"discovery_draft" jsonb,
	"revision" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "projects_lifecycle_valid" CHECK ("projects"."lifecycle" in ('active', 'archived')),
	CONSTRAINT "projects_planning_stage_valid" CHECK ("projects"."planning_stage" in ('idea', 'discovery', 'tech-stack', 'features', 'workspace')),
	CONSTRAINT "projects_revision_valid" CHECK ("projects"."revision" >= 0),
	CONSTRAINT "projects_name_not_blank" CHECK (char_length(btrim("projects"."name")) > 0),
	CONSTRAINT "projects_archive_metadata_valid" CHECK (("projects"."lifecycle" = 'active' AND "projects"."archived_at" is null) or ("projects"."lifecycle" = 'archived' AND "projects"."archived_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_owner_id_accounts_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_projects_owner_deleted_at" ON "projects" USING btree ("owner_id","deleted_at");