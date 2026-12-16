CREATE TYPE "public"."ai_competence_level" AS ENUM('starter', 'basic', 'professional');--> statement-breakpoint
ALTER TABLE "organisation" ADD COLUMN "ai_competence_level" "ai_competence_level" DEFAULT 'professional' NOT NULL;--> statement-breakpoint
ALTER TABLE "organisation" ADD COLUMN "ai_escalation_declarations" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_use_case" ADD COLUMN "competence_level" "ai_competence_level";--> statement-breakpoint
ALTER TABLE "ai_use_case" ADD COLUMN "affected_groups" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_use_case" ADD COLUMN "output_reviewer" text;--> statement-breakpoint
ALTER TABLE "ai_use_case" ADD COLUMN "switch_off_method" text;