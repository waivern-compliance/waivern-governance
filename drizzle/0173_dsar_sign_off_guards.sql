-- Who signs off a subject access disclosure (issue #117): a second person by
-- default, or the handler alone, with the reason why.
ALTER TABLE "data_subject_request" ADD CONSTRAINT "data_subject_request_sign_off" CHECK (disclosure_sign_off IN ('second_person', 'handler'));
--> statement-breakpoint
ALTER TABLE "data_subject_request" ADD CONSTRAINT "data_subject_request_sign_off_says_why" CHECK (disclosure_sign_off <> 'handler' OR (sign_off_reason IS NOT NULL AND btrim(sign_off_reason) <> ''));
--> statement-breakpoint

-- Chosen at the start: once a disclosure has been submitted, who signs it off
-- is part of what was submitted and approved, and cannot be changed after.
CREATE OR REPLACE FUNCTION data_subject_request_sign_off_fixed() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.disclosure_sign_off IS DISTINCT FROM OLD.disclosure_sign_off
      OR NEW.sign_off_reason IS DISTINCT FROM OLD.sign_off_reason)
     AND EXISTS (SELECT 1 FROM dsr_disclosure WHERE request_id = NEW.id) THEN
    RAISE EXCEPTION 'The sign-off of a subject access request cannot change once a disclosure has been submitted';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER data_subject_request_sign_off_fixed
  BEFORE UPDATE OF disclosure_sign_off, sign_off_reason ON "data_subject_request"
  FOR EACH ROW EXECUTE FUNCTION data_subject_request_sign_off_fixed();
