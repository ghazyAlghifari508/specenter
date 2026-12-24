ALTER TABLE "execution_operations" ADD COLUMN "progress" jsonb;--> statement-breakpoint
ALTER TABLE "execution_operations" ADD COLUMN "progress_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "execution_operations" ADD COLUMN "error_detail" text;