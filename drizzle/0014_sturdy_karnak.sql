ALTER TABLE "projects" ADD COLUMN "assistant_state" jsonb;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "assistant_write_revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_assistant_write_revision_valid" CHECK ("projects"."assistant_write_revision" >= 0);