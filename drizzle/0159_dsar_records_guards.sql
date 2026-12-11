-- Subject access disclosure (issue #117): records found for a request, the
-- people they mention, and what was decided about each span of text.
--
-- Tenant isolation, as for every table that carries its organisation (0052).
-- Every link inside the feature names a row of the same organisation, so a
-- redaction cannot point at another organisation's record or third party.
-- What was decided is never rewritten: a redaction and its decisions are
-- append-only for the application, and a changed mind is a new decision.
-- Rows still go with their request or organisation by cascade, which
-- Postgres performs as the table's owner.

ALTER TABLE "dsr_record" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON "dsr_record"
  USING (organisation_id = app_current_organisation())
  WITH CHECK (organisation_id = app_current_organisation());
--> statement-breakpoint
ALTER TABLE "dsr_third_party" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON "dsr_third_party"
  USING (organisation_id = app_current_organisation())
  WITH CHECK (organisation_id = app_current_organisation());
--> statement-breakpoint
ALTER TABLE "dsr_redaction" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON "dsr_redaction"
  USING (organisation_id = app_current_organisation())
  WITH CHECK (organisation_id = app_current_organisation());
--> statement-breakpoint
ALTER TABLE "dsr_redaction_decision" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON "dsr_redaction_decision"
  USING (organisation_id = app_current_organisation())
  WITH CHECK (organisation_id = app_current_organisation());
--> statement-breakpoint
ALTER TABLE "dsr_open" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON "dsr_open"
  USING (organisation_id = app_current_organisation())
  WITH CHECK (organisation_id = app_current_organisation());
--> statement-breakpoint

REVOKE UPDATE, DELETE, TRUNCATE ON "dsr_redaction" FROM govern_tenant;
--> statement-breakpoint
REVOKE UPDATE, DELETE, TRUNCATE ON "dsr_redaction_decision" FROM govern_tenant;
--> statement-breakpoint
-- A record's file, size and text are what was read; only what is decided
-- about it changes.
REVOKE UPDATE, DELETE, TRUNCATE ON "dsr_record" FROM govern_tenant;
--> statement-breakpoint
GRANT UPDATE (document_id, disposition, disposition_reason, disposition_rationale, disposed_by, disposed_at, attested_by, attested_by_label, attested_at) ON "dsr_record" TO govern_tenant;
--> statement-breakpoint

-- A span lies inside the text it was taken from.
ALTER TABLE "dsr_redaction" ADD CONSTRAINT "dsr_redaction_span" CHECK (start >= 0 AND "end" > start);
--> statement-breakpoint
ALTER TABLE "dsr_redaction_decision" ADD CONSTRAINT "dsr_redaction_decision_span" CHECK ((start IS NULL AND "end" IS NULL) OR (start >= 0 AND "end" > start));
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "data_subject_request_org_id_key" ON "data_subject_request" (organisation_id, id);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "data_subject_request_scope_org_id_key" ON "data_subject_request_scope" (organisation_id, id);
--> statement-breakpoint
CREATE UNIQUE INDEX "dsr_record_org_id_key" ON "dsr_record" (organisation_id, id);
--> statement-breakpoint
CREATE UNIQUE INDEX "dsr_third_party_org_id_key" ON "dsr_third_party" (organisation_id, id);
--> statement-breakpoint
CREATE UNIQUE INDEX "dsr_redaction_org_id_key" ON "dsr_redaction" (organisation_id, id);
--> statement-breakpoint
ALTER TABLE "dsr_record" ADD CONSTRAINT "dsr_record_request_id_same_org" FOREIGN KEY (organisation_id, "request_id") REFERENCES "data_subject_request" (organisation_id, id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "dsr_record" ADD CONSTRAINT "dsr_record_scope_id_same_org" FOREIGN KEY (organisation_id, "scope_id") REFERENCES "data_subject_request_scope" (organisation_id, id);
--> statement-breakpoint
ALTER TABLE "dsr_record" ADD CONSTRAINT "dsr_record_document_id_same_org" FOREIGN KEY (organisation_id, "document_id") REFERENCES "document" (organisation_id, id);
--> statement-breakpoint
ALTER TABLE "dsr_third_party" ADD CONSTRAINT "dsr_third_party_request_id_same_org" FOREIGN KEY (organisation_id, "request_id") REFERENCES "data_subject_request" (organisation_id, id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "dsr_redaction" ADD CONSTRAINT "dsr_redaction_record_id_same_org" FOREIGN KEY (organisation_id, "record_id") REFERENCES "dsr_record" (organisation_id, id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "dsr_redaction" ADD CONSTRAINT "dsr_redaction_third_party_id_same_org" FOREIGN KEY (organisation_id, "third_party_id") REFERENCES "dsr_third_party" (organisation_id, id);
--> statement-breakpoint
ALTER TABLE "dsr_redaction_decision" ADD CONSTRAINT "dsr_redaction_decision_redaction_id_same_org" FOREIGN KEY (organisation_id, "redaction_id") REFERENCES "dsr_redaction" (organisation_id, id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "dsr_open" ADD CONSTRAINT "dsr_open_request_id_same_org" FOREIGN KEY (organisation_id, "request_id") REFERENCES "data_subject_request" (organisation_id, id) ON DELETE CASCADE;
