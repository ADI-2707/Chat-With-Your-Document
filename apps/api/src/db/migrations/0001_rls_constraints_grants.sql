ALTER TABLE "documents"
  ADD CONSTRAINT "documents_current_version_user_fk"
  FOREIGN KEY ("current_version_id", "user_id")
  REFERENCES "public"."document_versions"("id", "user_id")
  ON DELETE SET NULL ("current_version_id")
  DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint

ALTER TABLE "citations" DROP CONSTRAINT "citations_document_user_fk";--> statement-breakpoint
ALTER TABLE "citations"
  ADD CONSTRAINT "citations_document_user_fk"
  FOREIGN KEY ("document_id", "user_id")
  REFERENCES "public"."documents"("id", "user_id")
  ON DELETE SET NULL ("document_id")
  ON UPDATE NO ACTION;--> statement-breakpoint

ALTER TABLE "citations" DROP CONSTRAINT "citations_version_user_fk";--> statement-breakpoint
ALTER TABLE "citations"
  ADD CONSTRAINT "citations_version_user_fk"
  FOREIGN KEY ("version_id", "user_id")
  REFERENCES "public"."document_versions"("id", "user_id")
  ON DELETE SET NULL ("version_id")
  ON UPDATE NO ACTION;--> statement-breakpoint

GRANT USAGE ON SCHEMA public TO lens_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO lens_app;--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO lens_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO lens_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO lens_app;--> statement-breakpoint

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['documents', 'document_versions', 'chunks', 'conversations', 'messages', 'citations']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      $p$CREATE POLICY tenant_isolation ON %I
        USING (user_id = nullif(current_setting('app.user_id', true), '')::uuid)
        WITH CHECK (user_id = nullif(current_setting('app.user_id', true), '')::uuid)$p$,
      t
    );
  END LOOP;
END $$;
