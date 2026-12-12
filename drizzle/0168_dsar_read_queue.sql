CREATE TYPE "public"."dsr_read_job_status" AS ENUM('queued', 'running', 'done', 'failed', 'cancelled');--> statement-breakpoint
CREATE TABLE "dsr_read_job" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"record_id" uuid NOT NULL,
	"with_model" boolean NOT NULL,
	"status" "dsr_read_job_status" DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"run_id" uuid,
	"failure" text,
	"requested_by" uuid,
	"requested_by_label" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "dsr_read_job" ADD CONSTRAINT "dsr_read_job_organisation_id_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_read_job" ADD CONSTRAINT "dsr_read_job_request_id_data_subject_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."data_subject_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_read_job" ADD CONSTRAINT "dsr_read_job_record_id_dsr_record_id_fk" FOREIGN KEY ("record_id") REFERENCES "public"."dsr_record"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_read_job" ADD CONSTRAINT "dsr_read_job_run_id_dsr_read_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."dsr_read_run"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsr_read_job" ADD CONSTRAINT "dsr_read_job_requested_by_app_user_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dsr_read_job_request_idx" ON "dsr_read_job" USING btree ("request_id","created_at");--> statement-breakpoint
CREATE INDEX "dsr_read_job_status_idx" ON "dsr_read_job" USING btree ("organisation_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "dsr_read_job_open_key" ON "dsr_read_job" USING btree ("record_id","with_model") WHERE status in ('queued', 'running');