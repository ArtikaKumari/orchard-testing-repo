-- 039_template_field_definitions.sql
-- Template field definitions and report field values with provenance tracking

BEGIN;

-- =============================================================================
-- 1. Template Field Definitions (schema per template)
-- =============================================================================

CREATE TABLE IF NOT EXISTS template_field_definitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_code TEXT NOT NULL,
  field_code TEXT NOT NULL,
  field_type TEXT NOT NULL CHECK (field_type IN ('text', 'date', 'select', 'textarea', 'question_list', 'content_section')),
  display_name TEXT NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 0,
  group_name TEXT,
  allowed_values JSONB,
  placeholder TEXT,
  required BOOLEAN NOT NULL DEFAULT false,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(template_code, field_code)
);

CREATE INDEX IF NOT EXISTS idx_tfd_template ON template_field_definitions(template_code);
CREATE INDEX IF NOT EXISTS idx_tfd_group ON template_field_definitions(template_code, group_name);

-- =============================================================================
-- 2. Report Field Values (actual values per report with provenance)
-- =============================================================================

CREATE TABLE IF NOT EXISTS report_field_values (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  field_code TEXT NOT NULL,
  value TEXT,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'clickup', 'loi', 'agent')),
  source_metadata JSONB DEFAULT '{}'::jsonb,
  conflict_flag BOOLEAN NOT NULL DEFAULT false,
  last_modified_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(report_id, field_code)
);

CREATE INDEX IF NOT EXISTS idx_rfv_report ON report_field_values(report_id);
CREATE INDEX IF NOT EXISTS idx_rfv_conflicts ON report_field_values(report_id) WHERE conflict_flag = true;

-- =============================================================================
-- 3. Trigger: auto-create field value rows when a report is created
-- =============================================================================

CREATE OR REPLACE FUNCTION create_field_values_from_template()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO report_field_values (report_id, field_code, value, source)
  SELECT
    NEW.id,
    tfd.field_code,
    NULL,
    'manual'
  FROM template_field_definitions tfd
  WHERE tfd.template_code = NEW.template_code
    AND tfd.field_type != 'content_section';

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_create_field_values ON reports;
CREATE TRIGGER trigger_create_field_values
  AFTER INSERT ON reports
  FOR EACH ROW
  EXECUTE FUNCTION create_field_values_from_template();

-- =============================================================================
-- 4. Backfill field values for existing reports
-- =============================================================================

-- This will run after migration 040 seeds the field definitions.
-- For now, just ensure the tables exist. Backfill happens in 040.

COMMIT;
