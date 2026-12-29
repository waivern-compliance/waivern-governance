-- Tenant isolation, as for every table that carries its organisation (0052).
ALTER TABLE "policy_acknowledgement" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON "policy_acknowledgement"
  USING (organisation_id = app_current_organisation())
  WITH CHECK (organisation_id = app_current_organisation());
--> statement-breakpoint
-- A confirmation is of a version of its own policy, in its own organisation,
-- while that version is in force: nobody can have read a draft as the rules,
-- or be shown to have confirmed a version after another replaced it. Once
-- made it stands. Deleting the person's account empties the reference and
-- keeps the label.
CREATE FUNCTION policy_acknowledgement_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF (NEW.id, NEW.organisation_id, NEW.policy_id, NEW.version_id,
        NEW.user_label, NEW.acknowledged_at)
       IS DISTINCT FROM
       (OLD.id, OLD.organisation_id, OLD.policy_id, OLD.version_id,
        OLD.user_label, OLD.acknowledged_at)
       OR (NEW.user_id IS DISTINCT FROM OLD.user_id AND NEW.user_id IS NOT NULL)
    THEN
      RAISE EXCEPTION 'A confirmation of a policy cannot be changed'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM policy_version
     WHERE id = NEW.version_id
       AND policy_id = NEW.policy_id
       AND organisation_id = NEW.organisation_id
       AND status = 'approved'
  ) THEN
    RAISE EXCEPTION 'A confirmation names the version in force of a policy of its own organisation'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER policy_acknowledgement_guard
  BEFORE INSERT OR UPDATE ON "policy_acknowledgement"
  FOR EACH ROW EXECUTE FUNCTION policy_acknowledgement_guard();
