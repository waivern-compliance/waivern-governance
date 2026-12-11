CREATE TYPE "public"."dsr_suggestion_origin" AS ENUM('pattern', 'model');--> statement-breakpoint
CREATE TYPE "public"."dsr_suggestion_outcome" AS ENUM('taken', 'rejected');--> statement-breakpoint
CREATE TABLE "dsr_read_run" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"record_id" uuid NOT NULL,
	"text_sha256" text NOT NULL,
	"model" text,
	"provider_kind" text,
	"prompt_version" text,
	"chunks" integer DEFAULT 0 NOT NULL,
	"input_sha256" text,
	"pseudonymised" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"pattern_findings" integer DEFAULT 0 NOT NULL,
	"model_findings" integer DEFAULT 0 NOT NULL,
	"dropped_findings" integer DEFAULT 0 NOT NULL,
	"failure" text,
	"diagnostics" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"requested_by" uuid,
	"requested_by_label" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dsr_suggestion_decision" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"suggestion_id" uuid NOT NULL,
	"outcome" "dsr_suggestion_outcome" NOT NULL,
	"redaction_id" uuid,
	"rationale" text,
	"decided_by" uuid,
	"decided_by_label" text NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dsr_suggestion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"record_id" uuid NOT NULL,
	"run_id" uuid NOT NULL,
	"origin" "dsr_suggestion_origin" NOT NULL,
	"category" "dsr_redaction_category" NOT NULL,
	"start" integer NOT NULL,
	"end" integer NOT NULL,
	"quoted_text" text,
	"quoted_sha256" text NOT NULL,
	"kind" text,
	"person_label" text,
	"capacity" "dsr_capacity",
	"para17" text,
	"proposed_reason" text,
	"model_reason" text,
	"prompt_version" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "dsr_read_run" ADD CONSTRAINT "dsr_read_run_organisation_id_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_read_run" ADD CONSTRAINT "dsr_read_run_request_id_data_subject_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."data_subject_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_read_run" ADD CONSTRAINT "dsr_read_run_record_id_dsr_record_id_fk" FOREIGN KEY ("record_id") REFERENCES "public"."dsr_record"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_read_run" ADD CONSTRAINT "dsr_read_run_requested_by_app_user_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_suggestion_decision" ADD CONSTRAINT "dsr_suggestion_decision_organisation_id_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_suggestion_decision" ADD CONSTRAINT "dsr_suggestion_decision_suggestion_id_dsr_suggestion_id_fk" FOREIGN KEY ("suggestion_id") REFERENCES "public"."dsr_suggestion"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_suggestion_decision" ADD CONSTRAINT "dsr_suggestion_decision_redaction_id_dsr_redaction_id_fk" FOREIGN KEY ("redaction_id") REFERENCES "public"."dsr_redaction"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_suggestion_decision" ADD CONSTRAINT "dsr_suggestion_decision_decided_by_app_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_suggestion" ADD CONSTRAINT "dsr_suggestion_organisation_id_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_suggestion" ADD CONSTRAINT "dsr_suggestion_request_id_data_subject_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."data_subject_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_suggestion" ADD CONSTRAINT "dsr_suggestion_record_id_dsr_record_id_fk" FOREIGN KEY ("record_id") REFERENCES "public"."dsr_record"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_suggestion" ADD CONSTRAINT "dsr_suggestion_run_id_dsr_read_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."dsr_read_run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dsr_read_run_record_idx" ON "dsr_read_run" USING btree ("record_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "dsr_suggestion_decision_key" ON "dsr_suggestion_decision" USING btree ("suggestion_id");--> statement-breakpoint
CREATE INDEX "dsr_suggestion_record_idx" ON "dsr_suggestion" USING btree ("record_id","start");--> statement-breakpoint
CREATE INDEX "dsr_suggestion_run_idx" ON "dsr_suggestion" USING btree ("run_id");