ALTER TYPE "public"."dsr_suggestion_origin" ADD VALUE 'propagated';--> statement-breakpoint
ALTER TABLE "dsr_suggestion" ALTER COLUMN "run_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "dsr_suggestion" ADD COLUMN "source_redaction_id" uuid;--> statement-breakpoint
ALTER TABLE "dsr_suggestion" ADD COLUMN "third_party_id" uuid;--> statement-breakpoint
ALTER TABLE "dsr_suggestion" ADD CONSTRAINT "dsr_suggestion_source_redaction_id_dsr_redaction_id_fk" FOREIGN KEY ("source_redaction_id") REFERENCES "public"."dsr_redaction"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_suggestion" ADD CONSTRAINT "dsr_suggestion_third_party_id_dsr_third_party_id_fk" FOREIGN KEY ("third_party_id") REFERENCES "public"."dsr_third_party"("id") ON DELETE set null ON UPDATE no action;