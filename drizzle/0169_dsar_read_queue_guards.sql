-- The queue of subject access records waiting to be read (issue #117).
--
-- Tenant isolation, as for every table that carries its organisation (0052).
-- The worker moves a job through its states, so the application may update
-- it, but never delete one: a job is the record that reading was asked for,
-- by whom, and what came of it. Rows go with their record, request or
-- organisation by cascade, which Postgres performs as the table's owner.

ALTER TABLE "dsr_read_job" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON "dsr_read_job"
  USING (organisation_id = app_current_organisation())
  WITH CHECK (organisation_id = app_current_organisation());
--> statement-breakpoint
REVOKE DELETE, TRUNCATE ON "dsr_read_job" FROM govern_tenant;
--> statement-breakpoint

ALTER TABLE "dsr_read_job" ADD CONSTRAINT "dsr_read_job_attempts" CHECK (attempts >= 0);
--> statement-breakpoint
ALTER TABLE "dsr_read_job" ADD CONSTRAINT "dsr_read_job_failed_says_why" CHECK (status <> 'failed' OR (failure IS NOT NULL AND btrim(failure) <> ''));
--> statement-breakpoint

-- The record is one of the request's own, and the run one of the
-- organisation's.
ALTER TABLE "dsr_read_job" ADD CONSTRAINT "dsr_read_job_request_id_same_org" FOREIGN KEY (organisation_id, "request_id") REFERENCES "data_subject_request" (organisation_id, id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "dsr_read_job" ADD CONSTRAINT "dsr_read_job_record_id_same_request" FOREIGN KEY (request_id, "record_id") REFERENCES "dsr_record" (request_id, id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "dsr_read_job" ADD CONSTRAINT "dsr_read_job_run_id_same_org" FOREIGN KEY (organisation_id, "run_id") REFERENCES "dsr_read_run" (organisation_id, id);
