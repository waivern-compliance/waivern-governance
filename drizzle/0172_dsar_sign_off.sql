ALTER TABLE "data_subject_request" ADD COLUMN "disclosure_sign_off" text DEFAULT 'second_person' NOT NULL;--> statement-breakpoint
ALTER TABLE "data_subject_request" ADD COLUMN "sign_off_reason" text;