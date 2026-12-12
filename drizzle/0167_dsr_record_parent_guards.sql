-- An attachment's record belongs to the same request as the email it came
-- from, and so to the same organisation (issue #117).
CREATE UNIQUE INDEX "dsr_record_request_id_key" ON "dsr_record" (request_id, id);
--> statement-breakpoint
ALTER TABLE "dsr_record" ADD CONSTRAINT "dsr_record_parent_record_id_same_request" FOREIGN KEY (request_id, "parent_record_id") REFERENCES "dsr_record" (request_id, id) ON DELETE CASCADE;
