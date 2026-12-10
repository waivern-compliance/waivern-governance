ALTER TYPE "public"."task_type" ADD VALUE 'appetite_approval';--> statement-breakpoint
CREATE TABLE "user_email_preference" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"enabled" boolean NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_email_preference" ADD CONSTRAINT "user_email_preference_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "user_email_preference_kind_idx" ON "user_email_preference" USING btree ("user_id","kind");