ALTER TABLE "projects" ADD COLUMN "confirmed_discovery" jsonb;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "tech_stack_draft" jsonb;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "feature_generation_handoff" jsonb;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "discovery_write_revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "tech_stack_write_revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_discovery_write_revision_valid" CHECK ("projects"."discovery_write_revision" >= 0);--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_tech_stack_write_revision_valid" CHECK ("projects"."tech_stack_write_revision" >= 0);