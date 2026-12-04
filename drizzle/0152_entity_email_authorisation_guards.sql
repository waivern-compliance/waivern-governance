-- Whether a legal entity's people may be emailed from Waivern's shared hosted
-- service is Waivern's decision as the operator, not the organisation's.
--
-- An organisation's work reads the authorisation, to know whether to send, but
-- may never write it: otherwise any code path that forgot to check, or a form
-- posted by hand, could let an organisation authorise itself. So the tenant
-- role keeps SELECT and loses everything else. Only the platform's own work,
-- which runs as the owner outside any organisation, writes here. Rows still
-- go with their entity or organisation by cascade, which Postgres performs
-- as the table's owner.

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON "entity_email_authorisation" FROM govern_tenant;
--> statement-breakpoint
ALTER TABLE "entity_email_authorisation" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON "entity_email_authorisation"
  USING (organisation_id = app_current_organisation())
  WITH CHECK (organisation_id = app_current_organisation());
--> statement-breakpoint

-- An authorisation, and a notification, name an entity of their own
-- organisation.
ALTER TABLE "entity_email_authorisation" ADD CONSTRAINT "entity_email_authorisation_entity_id_same_org" FOREIGN KEY (organisation_id, "entity_id") REFERENCES "entity" (organisation_id, id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_entity_id_same_org" FOREIGN KEY (organisation_id, "entity_id") REFERENCES "entity" (organisation_id, id) ON DELETE CASCADE;
