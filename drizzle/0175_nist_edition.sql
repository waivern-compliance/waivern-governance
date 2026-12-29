CREATE TYPE "public"."nist_edition" AS ENUM('ai_rmf_1_0', 'si_rmf_2_0_draft');--> statement-breakpoint
ALTER TABLE "organisation" ADD COLUMN "nist_edition" "nist_edition" DEFAULT 'ai_rmf_1_0' NOT NULL;--> statement-breakpoint
ALTER TABLE "framework_profile_item" ADD COLUMN "edition" text;