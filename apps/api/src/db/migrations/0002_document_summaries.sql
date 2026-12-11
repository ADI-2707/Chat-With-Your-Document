CREATE TABLE "document_summaries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"coverage_mode" text NOT NULL,
	"chunk_count" integer NOT NULL,
	"content" text NOT NULL,
	"citations_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_summaries_version_id_unique" UNIQUE("version_id"),
	CONSTRAINT "document_summaries_coverage_check" CHECK ("document_summaries"."coverage_mode" IN ('full', 'sampled'))
);
--> statement-breakpoint
ALTER TABLE "document_summaries" ADD CONSTRAINT "document_summaries_version_user_fk" FOREIGN KEY ("version_id","user_id") REFERENCES "public"."document_versions"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_summaries" ADD CONSTRAINT "document_summaries_document_user_fk" FOREIGN KEY ("document_id","user_id") REFERENCES "public"."documents"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "document_summaries_user_doc_idx" ON "document_summaries" USING btree ("user_id","document_id");--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "document_summaries" TO lens_app;--> statement-breakpoint
ALTER TABLE "document_summaries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "document_summaries" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY tenant_isolation ON "document_summaries"
  USING (user_id = nullif(current_setting('app.user_id', true), '')::uuid)
  WITH CHECK (user_id = nullif(current_setting('app.user_id', true), '')::uuid);