ALTER TABLE "ac_documents" ADD COLUMN "source_requirement_digests" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "ac_documents" ADD COLUMN "acceptance_preview" jsonb;--> statement-breakpoint
ALTER TABLE "prd_documents" ADD COLUMN "main_preview" jsonb NOT NULL;