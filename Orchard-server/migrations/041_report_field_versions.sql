-- 041_report_field_versions.sql
-- Immutable append-only version log for report field values

BEGIN;

CREATE TABLE IF NOT EXISTS report_field_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  field_code TEXT NOT NULL,
  value TEXT,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'clickup', 'loi', 'agent')),
  source_metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_field_versions_report_field
  ON report_field_versions(report_id, field_code);

CREATE INDEX IF NOT EXISTS idx_field_versions_created
  ON report_field_versions(report_id, field_code, created_at DESC);

COMMIT;
