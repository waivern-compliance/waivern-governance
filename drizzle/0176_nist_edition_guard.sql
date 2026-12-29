-- The SI RMF 2.0 draft is an edition of NIST's framework. An organisation on
-- it cannot follow another framework until somebody allowed to switches the
-- draft off, so moving framework can never do that for them.
--
-- Compared as text: a new database runs every migration in one transaction,
-- where Postgres refuses to use the enum value an earlier one added.
ALTER TABLE "organisation" ADD CONSTRAINT "organisation_nist_edition_follows_nist"
  CHECK ("nist_edition"::text = 'ai_rmf_1_0' OR "ai_framework"::text = 'nist_ai_rmf');
