CREATE TYPE "public"."dsr_disclosure_status" AS ENUM('awaiting_approval', 'returned', 'approved', 'released', 'superseded');--> statement-breakpoint
ALTER TYPE "public"."task_type" ADD VALUE 'dsr_disclosure_approval' BEFORE 'pecr_scan_changes';--> statement-breakpoint
CREATE TABLE "dsr_disclosure_check" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"disclosure_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"checked_by" uuid NOT NULL,
	"checked_by_label" text NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dsr_disclosure" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"status" "dsr_disclosure_status" NOT NULL,
	"manifest" jsonb NOT NULL,
	"manifest_sha256" text NOT NULL,
	"leak_check" jsonb NOT NULL,
	"sample_seed" text NOT NULL,
	"letter_text" text NOT NULL,
	"pack_document_id" uuid,
	"pack_sha256" text NOT NULL,
	"submitted_by" uuid,
	"submitted_by_label" text NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_by" uuid,
	"decided_by_label" text,
	"decided_at" timestamp with time zone,
	"approval_note" text,
	"return_reason" text,
	"released_at" timestamp with time zone,
	"release_channel" text,
	"released_by" uuid,
	"released_by_label" text
);
--> statement-breakpoint
ALTER TABLE "organisation" ADD COLUMN "dsar_marker_shows_reason" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "dsr_record" ADD COLUMN "disposition_reason_withheld" text;--> statement-breakpoint
ALTER TABLE "dsr_record" ADD COLUMN "output_document_id" uuid;--> statement-breakpoint
ALTER TABLE "dsr_record" ADD COLUMN "output_readable" boolean;--> statement-breakpoint
ALTER TABLE "dsr_record" ADD COLUMN "checked_by_eye_by" uuid;--> statement-breakpoint
ALTER TABLE "dsr_record" ADD COLUMN "checked_by_eye_by_label" text;--> statement-breakpoint
ALTER TABLE "dsr_record" ADD COLUMN "checked_by_eye_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "dsr_disclosure_check" ADD CONSTRAINT "dsr_disclosure_check_organisation_id_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_disclosure_check" ADD CONSTRAINT "dsr_disclosure_check_disclosure_id_dsr_disclosure_id_fk" FOREIGN KEY ("disclosure_id") REFERENCES "public"."dsr_disclosure"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_disclosure_check" ADD CONSTRAINT "dsr_disclosure_check_checked_by_app_user_id_fk" FOREIGN KEY ("checked_by") REFERENCES "public"."app_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_disclosure" ADD CONSTRAINT "dsr_disclosure_organisation_id_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_disclosure" ADD CONSTRAINT "dsr_disclosure_request_id_data_subject_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."data_subject_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_disclosure" ADD CONSTRAINT "dsr_disclosure_pack_document_id_document_id_fk" FOREIGN KEY ("pack_document_id") REFERENCES "public"."document"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_disclosure" ADD CONSTRAINT "dsr_disclosure_submitted_by_app_user_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_disclosure" ADD CONSTRAINT "dsr_disclosure_decided_by_app_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_disclosure" ADD CONSTRAINT "dsr_disclosure_released_by_app_user_id_fk" FOREIGN KEY ("released_by") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "dsr_disclosure_check_key" ON "dsr_disclosure_check" USING btree ("disclosure_id","item_id","checked_by");--> statement-breakpoint
CREATE UNIQUE INDEX "dsr_disclosure_request_version_key" ON "dsr_disclosure" USING btree ("request_id","version");--> statement-breakpoint
ALTER TABLE "dsr_record" ADD CONSTRAINT "dsr_record_output_document_id_document_id_fk" FOREIGN KEY ("output_document_id") REFERENCES "public"."document"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_record" ADD CONSTRAINT "dsr_record_checked_by_eye_by_app_user_id_fk" FOREIGN KEY ("checked_by_eye_by") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;