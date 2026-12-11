CREATE TYPE "public"."dsr_capacity" AS ENUM('official', 'private', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."dsr_consent" AS ENUM('not_sought', 'sought', 'given', 'refused', 'not_possible');--> statement-breakpoint
CREATE TYPE "public"."dsr_record_disposition" AS ENUM('undecided', 'release', 'withhold', 'not_requester', 'manual_unstructured');--> statement-breakpoint
CREATE TYPE "public"."dsr_record_text_status" AS ENUM('read', 'unreadable');--> statement-breakpoint
CREATE TYPE "public"."dsr_redaction_category" AS ENUM('third_party', 'third_party_special', 'not_requester', 'exemption');--> statement-breakpoint
CREATE TYPE "public"."dsr_redaction_origin" AS ENUM('manual', 'pattern', 'model', 'propagated');--> statement-breakpoint
CREATE TYPE "public"."dsr_redaction_outcome" AS ENUM('redact', 'disclose', 'changed');--> statement-breakpoint
CREATE TYPE "public"."dsr_third_party_decision" AS ENUM('undecided', 'disclose', 'redact');--> statement-breakpoint
ALTER TYPE "public"."record_type" ADD VALUE 'dsr_record';--> statement-breakpoint
ALTER TYPE "public"."record_type" ADD VALUE 'dsr_disclosure';--> statement-breakpoint
CREATE TABLE "dsr_open" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"subject_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"first_opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"opens" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dsr_record" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"scope_id" uuid,
	"document_id" uuid,
	"filename" text NOT NULL,
	"content_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"sha256" text NOT NULL,
	"text_status" "dsr_record_text_status" NOT NULL,
	"unreadable_reason" text,
	"text_note" text,
	"extracted_text" text,
	"text_sha256" text,
	"disposition" "dsr_record_disposition" DEFAULT 'undecided' NOT NULL,
	"disposition_reason" text,
	"disposition_rationale" text,
	"disposed_by" uuid,
	"disposed_at" timestamp with time zone,
	"attested_by" uuid,
	"attested_by_label" text,
	"attested_at" timestamp with time zone,
	"created_by" uuid,
	"created_by_label" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dsr_redaction_decision" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"redaction_id" uuid NOT NULL,
	"outcome" "dsr_redaction_outcome" NOT NULL,
	"start" integer,
	"end" integer,
	"reason" text,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"rationale" text,
	"decided_by" uuid,
	"decided_by_label" text NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dsr_redaction" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"record_id" uuid NOT NULL,
	"third_party_id" uuid,
	"origin" "dsr_redaction_origin" NOT NULL,
	"category" "dsr_redaction_category" NOT NULL,
	"start" integer NOT NULL,
	"end" integer NOT NULL,
	"quoted_text" text,
	"quoted_sha256" text NOT NULL,
	"proposed_reason" text,
	"created_by" uuid,
	"created_by_label" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dsr_third_party" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"label" text NOT NULL,
	"capacity" "dsr_capacity" DEFAULT 'unknown' NOT NULL,
	"para17" text,
	"information" text,
	"consent" "dsr_consent" DEFAULT 'not_sought' NOT NULL,
	"consent_note" text,
	"decision" "dsr_third_party_decision" DEFAULT 'undecided' NOT NULL,
	"rationale" text,
	"decided_by" uuid,
	"decided_by_label" text,
	"decided_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "dsr_open" ADD CONSTRAINT "dsr_open_organisation_id_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_open" ADD CONSTRAINT "dsr_open_request_id_data_subject_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."data_subject_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_open" ADD CONSTRAINT "dsr_open_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_record" ADD CONSTRAINT "dsr_record_organisation_id_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_record" ADD CONSTRAINT "dsr_record_request_id_data_subject_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."data_subject_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_record" ADD CONSTRAINT "dsr_record_scope_id_data_subject_request_scope_id_fk" FOREIGN KEY ("scope_id") REFERENCES "public"."data_subject_request_scope"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_record" ADD CONSTRAINT "dsr_record_document_id_document_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."document"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_record" ADD CONSTRAINT "dsr_record_disposed_by_app_user_id_fk" FOREIGN KEY ("disposed_by") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_record" ADD CONSTRAINT "dsr_record_attested_by_app_user_id_fk" FOREIGN KEY ("attested_by") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_record" ADD CONSTRAINT "dsr_record_created_by_app_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_redaction_decision" ADD CONSTRAINT "dsr_redaction_decision_organisation_id_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_redaction_decision" ADD CONSTRAINT "dsr_redaction_decision_redaction_id_dsr_redaction_id_fk" FOREIGN KEY ("redaction_id") REFERENCES "public"."dsr_redaction"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_redaction_decision" ADD CONSTRAINT "dsr_redaction_decision_decided_by_app_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_redaction" ADD CONSTRAINT "dsr_redaction_organisation_id_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_redaction" ADD CONSTRAINT "dsr_redaction_request_id_data_subject_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."data_subject_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_redaction" ADD CONSTRAINT "dsr_redaction_record_id_dsr_record_id_fk" FOREIGN KEY ("record_id") REFERENCES "public"."dsr_record"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_redaction" ADD CONSTRAINT "dsr_redaction_third_party_id_dsr_third_party_id_fk" FOREIGN KEY ("third_party_id") REFERENCES "public"."dsr_third_party"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_redaction" ADD CONSTRAINT "dsr_redaction_created_by_app_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_third_party" ADD CONSTRAINT "dsr_third_party_organisation_id_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_third_party" ADD CONSTRAINT "dsr_third_party_request_id_data_subject_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."data_subject_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_third_party" ADD CONSTRAINT "dsr_third_party_decided_by_app_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_third_party" ADD CONSTRAINT "dsr_third_party_created_by_app_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "dsr_open_subject_user_key" ON "dsr_open" USING btree ("subject_id","user_id");--> statement-breakpoint
CREATE INDEX "dsr_record_request_idx" ON "dsr_record" USING btree ("request_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "dsr_record_request_sha_key" ON "dsr_record" USING btree ("request_id","sha256");--> statement-breakpoint
CREATE INDEX "dsr_redaction_decision_redaction_idx" ON "dsr_redaction_decision" USING btree ("redaction_id","decided_at");--> statement-breakpoint
CREATE INDEX "dsr_redaction_record_idx" ON "dsr_redaction" USING btree ("record_id","start");--> statement-breakpoint
CREATE INDEX "dsr_redaction_third_party_idx" ON "dsr_redaction" USING btree ("third_party_id");--> statement-breakpoint
CREATE INDEX "dsr_third_party_request_idx" ON "dsr_third_party" USING btree ("request_id");