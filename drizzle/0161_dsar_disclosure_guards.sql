-- Subject access disclosure (issue #117): the pack submitted for approval,
-- what the approver looked at, and the manual and checked-by-eye routes for
-- a record's output.
--
-- Tenant isolation as for every table that carries its organisation (0052),
-- and every link inside the feature names a row of the same organisation.
-- A disclosure's contents (manifest, leak check, seed, letter, pack) are what
-- was approved, so only its status and what happened to it may change; what
-- the approver looked at is never rewritten.

ALTER TABLE "dsr_disclosure" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON "dsr_disclosure"
  USING (organisation_id = app_current_organisation())
  WITH CHECK (organisation_id = app_current_organisation());
--> statement-breakpoint
ALTER TABLE "dsr_disclosure_check" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON "dsr_disclosure_check"
  USING (organisation_id = app_current_organisation())
  WITH CHECK (organisation_id = app_current_organisation());
--> statement-breakpoint

REVOKE UPDATE, DELETE, TRUNCATE ON "dsr_disclosure" FROM govern_tenant;
--> statement-breakpoint
GRANT UPDATE (status, decided_by, decided_by_label, decided_at, approval_note, return_reason, released_at, release_channel, released_by, released_by_label) ON "dsr_disclosure" TO govern_tenant;
--> statement-breakpoint
REVOKE UPDATE, DELETE, TRUNCATE ON "dsr_disclosure_check" FROM govern_tenant;
--> statement-breakpoint
GRANT UPDATE (disposition_reason_withheld, output_document_id, output_readable, checked_by_eye_by, checked_by_eye_by_label, checked_by_eye_at) ON "dsr_record" TO govern_tenant;
--> statement-breakpoint

CREATE UNIQUE INDEX "dsr_disclosure_org_id_key" ON "dsr_disclosure" (organisation_id, id);
--> statement-breakpoint
ALTER TABLE "dsr_disclosure" ADD CONSTRAINT "dsr_disclosure_request_id_same_org" FOREIGN KEY (organisation_id, "request_id") REFERENCES "data_subject_request" (organisation_id, id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "dsr_disclosure" ADD CONSTRAINT "dsr_disclosure_pack_document_id_same_org" FOREIGN KEY (organisation_id, "pack_document_id") REFERENCES "document" (organisation_id, id);
--> statement-breakpoint
ALTER TABLE "dsr_disclosure_check" ADD CONSTRAINT "dsr_disclosure_check_disclosure_id_same_org" FOREIGN KEY (organisation_id, "disclosure_id") REFERENCES "dsr_disclosure" (organisation_id, id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "dsr_record" ADD CONSTRAINT "dsr_record_output_document_id_same_org" FOREIGN KEY (organisation_id, "output_document_id") REFERENCES "document" (organisation_id, id);
