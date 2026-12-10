-- A person's alert choices belong to them across every organisation, as the
-- switch on app_user does. An organisation's work reads the choices of its
-- own members, to know whom to email, and nobody else's. It never writes
-- them: the person changes their own from their profile, outside any
-- organisation's scope.

ALTER TABLE "user_email_preference" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_members ON "user_email_preference" FOR SELECT
  USING (EXISTS (SELECT 1 FROM membership m WHERE m.user_id = "user_email_preference".user_id AND m.organisation_id = app_current_organisation()));
