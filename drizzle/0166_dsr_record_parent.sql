ALTER TABLE "dsr_record" ADD COLUMN "parent_record_id" uuid;--> statement-breakpoint
ALTER TABLE "dsr_record" ADD CONSTRAINT "dsr_record_parent_record_id_dsr_record_id_fk" FOREIGN KEY ("parent_record_id") REFERENCES "public"."dsr_record"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dsr_record_parent_idx" ON "dsr_record" USING btree ("parent_record_id");