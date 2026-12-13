-- Suggestions carried from one subject access record to another (issue #117):
-- text decided in one record, found again in another of the same request.
--
-- A carried suggestion names the redaction or mention it was carried from
-- and has no reading; every other suggestion has its reading. The origin is
-- compared as text: the value was added in the migration before this one,
-- and an enum value cannot be used in the transaction that added it.
ALTER TABLE "dsr_suggestion" ADD CONSTRAINT "dsr_suggestion_source" CHECK (CASE WHEN origin::text = 'propagated' THEN source_redaction_id IS NOT NULL AND run_id IS NULL ELSE run_id IS NOT NULL AND source_redaction_id IS NULL END);
--> statement-breakpoint

-- What it was carried from, and the person proposed, are the same request's.
CREATE UNIQUE INDEX "dsr_redaction_request_id_key" ON "dsr_redaction" (request_id, id);
--> statement-breakpoint
CREATE UNIQUE INDEX "dsr_third_party_request_id_key" ON "dsr_third_party" (request_id, id);
--> statement-breakpoint
ALTER TABLE "dsr_suggestion" ADD CONSTRAINT "dsr_suggestion_source_redaction_id_same_request" FOREIGN KEY (request_id, "source_redaction_id") REFERENCES "dsr_redaction" (request_id, id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "dsr_suggestion" ADD CONSTRAINT "dsr_suggestion_third_party_id_same_request" FOREIGN KEY (request_id, "third_party_id") REFERENCES "dsr_third_party" (request_id, id);
