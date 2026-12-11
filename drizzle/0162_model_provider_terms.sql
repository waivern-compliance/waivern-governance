CREATE TABLE "model_provider_terms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"base_url" text NOT NULL,
	"model" text NOT NULL,
	"hosting" text NOT NULL,
	"supplier_id" uuid,
	"dpa_id" uuid,
	"retention_period" text NOT NULL,
	"no_training" boolean NOT NULL,
	"processing_location" text NOT NULL,
	"processing_place" text NOT NULL,
	"confirmed_by" uuid,
	"confirmed_by_label" text NOT NULL,
	"confirmed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "model_provider_terms" ADD CONSTRAINT "model_provider_terms_organisation_id_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "model_provider_terms" ADD CONSTRAINT "model_provider_terms_connection_id_integration_connection_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."integration_connection"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "model_provider_terms" ADD CONSTRAINT "model_provider_terms_supplier_id_supplier_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."supplier"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "model_provider_terms" ADD CONSTRAINT "model_provider_terms_dpa_id_dpa_id_fk" FOREIGN KEY ("dpa_id") REFERENCES "public"."dpa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "model_provider_terms" ADD CONSTRAINT "model_provider_terms_confirmed_by_app_user_id_fk" FOREIGN KEY ("confirmed_by") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "model_provider_terms_connection_idx" ON "model_provider_terms" USING btree ("connection_id","confirmed_at");