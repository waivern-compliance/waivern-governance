-- Reading subject access records (issue #117): runs, the suggestions they
-- make, and what a person did with each.
--
-- Tenant isolation, as for every table that carries its organisation (0052),
-- and every link names a row of the same organisation. Append-only for the
-- application: a run and its suggestions are what was found, and a decision
-- on a suggestion is never rewritten. Rows go with their record, request or
-- organisation by cascade, which Postgres performs as the table's owner.

ALTER TABLE "dsr_read_run" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON "dsr_read_run"
  USING (organisation_id = app_current_organisation())
  WITH CHECK (organisation_id = app_current_organisation());
--> statement-breakpoint
ALTER TABLE "dsr_suggestion" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON "dsr_suggestion"
  USING (organisation_id = app_current_organisation())
  WITH CHECK (organisation_id = app_current_organisation());
--> statement-breakpoint
ALTER TABLE "dsr_suggestion_decision" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON "dsr_suggestion_decision"
  USING (organisation_id = app_current_organisation())
  WITH CHECK (organisation_id = app_current_organisation());
--> statement-breakpoint

REVOKE UPDATE, DELETE, TRUNCATE ON "dsr_read_run" FROM govern_tenant;
--> statement-breakpoint
REVOKE UPDATE, DELETE, TRUNCATE ON "dsr_suggestion" FROM govern_tenant;
--> statement-breakpoint
REVOKE UPDATE, DELETE, TRUNCATE ON "dsr_suggestion_decision" FROM govern_tenant;
--> statement-breakpoint

-- A span lies inside the text it was taken from; a rejection says why, and
-- a suggestion taken up names what it became.
ALTER TABLE "dsr_suggestion" ADD CONSTRAINT "dsr_suggestion_span" CHECK (start >= 0 AND "end" > start);
--> statement-breakpoint
ALTER TABLE "dsr_suggestion_decision" ADD CONSTRAINT "dsr_suggestion_decision_outcome" CHECK ((outcome = 'taken' AND redaction_id IS NOT NULL) OR (outcome = 'rejected' AND redaction_id IS NULL AND rationale IS NOT NULL AND btrim(rationale) <> ''));
--> statement-breakpoint

CREATE UNIQUE INDEX "dsr_read_run_org_id_key" ON "dsr_read_run" (organisation_id, id);
--> statement-breakpoint
CREATE UNIQUE INDEX "dsr_suggestion_org_id_key" ON "dsr_suggestion" (organisation_id, id);
--> statement-breakpoint
ALTER TABLE "dsr_read_run" ADD CONSTRAINT "dsr_read_run_request_id_same_org" FOREIGN KEY (organisation_id, "request_id") REFERENCES "data_subject_request" (organisation_id, id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "dsr_read_run" ADD CONSTRAINT "dsr_read_run_record_id_same_org" FOREIGN KEY (organisation_id, "record_id") REFERENCES "dsr_record" (organisation_id, id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "dsr_suggestion" ADD CONSTRAINT "dsr_suggestion_request_id_same_org" FOREIGN KEY (organisation_id, "request_id") REFERENCES "data_subject_request" (organisation_id, id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "dsr_suggestion" ADD CONSTRAINT "dsr_suggestion_record_id_same_org" FOREIGN KEY (organisation_id, "record_id") REFERENCES "dsr_record" (organisation_id, id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "dsr_suggestion" ADD CONSTRAINT "dsr_suggestion_run_id_same_org" FOREIGN KEY (organisation_id, "run_id") REFERENCES "dsr_read_run" (organisation_id, id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "dsr_suggestion_decision" ADD CONSTRAINT "dsr_suggestion_decision_suggestion_id_same_org" FOREIGN KEY (organisation_id, "suggestion_id") REFERENCES "dsr_suggestion" (organisation_id, id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "dsr_suggestion_decision" ADD CONSTRAINT "dsr_suggestion_decision_redaction_id_same_org" FOREIGN KEY (organisation_id, "redaction_id") REFERENCES "dsr_redaction" (organisation_id, id) ON DELETE CASCADE;
