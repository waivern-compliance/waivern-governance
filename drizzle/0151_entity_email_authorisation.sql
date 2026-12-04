CREATE TABLE "entity_email_authorisation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"entity_id" uuid NOT NULL,
	"authorised_by_email" text NOT NULL,
	"authorised_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "entity_id" uuid;--> statement-breakpoint
ALTER TABLE "entity_email_authorisation" ADD CONSTRAINT "entity_email_authorisation_organisation_id_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entity_email_authorisation" ADD CONSTRAINT "entity_email_authorisation_entity_id_entity_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "entity_email_authorisation_entity_key" ON "entity_email_authorisation" USING btree ("entity_id");--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_entity_id_entity_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;