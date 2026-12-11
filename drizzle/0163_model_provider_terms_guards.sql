-- What an administrator confirmed about the organisation's model before it
-- may read subject access records (issue #117, decision 3).
--
-- Tenant isolation, as for every table that carries its organisation (0052),
-- and every link names a row of the same organisation. Append-only for the
-- application: a fresh confirmation is a new row, so the terms relied on for
-- a past reading can always be shown. Rows go with their connection or
-- organisation by cascade, which Postgres performs as the table's owner.

ALTER TABLE "model_provider_terms" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON "model_provider_terms"
  USING (organisation_id = app_current_organisation())
  WITH CHECK (organisation_id = app_current_organisation());
--> statement-breakpoint
REVOKE UPDATE, DELETE, TRUNCATE ON "model_provider_terms" FROM govern_tenant;
--> statement-breakpoint

-- A provider that trains on what it is sent cannot be confirmed, and a
-- supplier-hosted model names the supplier and its processor agreement.
ALTER TABLE "model_provider_terms" ADD CONSTRAINT "model_provider_terms_no_training" CHECK (no_training);
--> statement-breakpoint
ALTER TABLE "model_provider_terms" ADD CONSTRAINT "model_provider_terms_hosting" CHECK ((hosting = 'own_infrastructure' AND supplier_id IS NULL AND dpa_id IS NULL) OR (hosting = 'supplier' AND supplier_id IS NOT NULL AND dpa_id IS NOT NULL));
--> statement-breakpoint
ALTER TABLE "model_provider_terms" ADD CONSTRAINT "model_provider_terms_location" CHECK (processing_location IN ('uk', 'outside_uk'));
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "dpa_org_id_key" ON "dpa" (organisation_id, id);
--> statement-breakpoint
ALTER TABLE "model_provider_terms" ADD CONSTRAINT "model_provider_terms_connection_id_same_org" FOREIGN KEY (organisation_id, "connection_id") REFERENCES "integration_connection" (organisation_id, id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "model_provider_terms" ADD CONSTRAINT "model_provider_terms_supplier_id_same_org" FOREIGN KEY (organisation_id, "supplier_id") REFERENCES "supplier" (organisation_id, id);
--> statement-breakpoint
ALTER TABLE "model_provider_terms" ADD CONSTRAINT "model_provider_terms_dpa_id_same_org" FOREIGN KEY (organisation_id, "dpa_id") REFERENCES "dpa" (organisation_id, id);
