-- The log of emails sent is a record of what went out in an organisation's
-- name, so its work may add to it and settle how a send went, but never
-- rewrite what an email said or to whom, and never delete one before the end
-- of retention (EMAIL_LOG_RETENTION_DAYS in lib/email/log.ts, 365 days).
-- Rows still go with their entity or organisation by cascade, which Postgres
-- performs as the table's owner.

ALTER TABLE "email_message" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON "email_message"
  USING (organisation_id = app_current_organisation())
  WITH CHECK (organisation_id = app_current_organisation());
--> statement-breakpoint
CREATE POLICY email_message_retained ON "email_message"
  AS RESTRICTIVE FOR DELETE
  USING (created_at < now() - interval '365 days');
--> statement-breakpoint
REVOKE UPDATE, TRUNCATE ON "email_message" FROM govern_tenant;
--> statement-breakpoint
GRANT UPDATE (status, failure, provider_message_id, settled_at) ON "email_message" TO govern_tenant;
--> statement-breakpoint

-- A send is settled once, from `sending` to `sent` or `failed`.
CREATE FUNCTION email_message_settle_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status <> 'sending' OR NEW.status = 'sending' THEN
    RAISE EXCEPTION 'An email''s outcome is recorded once'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER email_message_settle_guard
  BEFORE UPDATE ON "email_message"
  FOR EACH ROW EXECUTE FUNCTION email_message_settle_guard();
--> statement-breakpoint

-- An email names an entity of its own organisation.
ALTER TABLE "email_message" ADD CONSTRAINT "email_message_entity_id_same_org" FOREIGN KEY (organisation_id, "entity_id") REFERENCES "entity" (organisation_id, id) ON DELETE CASCADE;
