-- 023_reports_schema.sql
-- Reports, templates, sections, and fact-section assignments

BEGIN;

-- =============================================================================
-- 1. Add matter_id to facts table for direct matter-level access
-- =============================================================================

ALTER TABLE facts ADD COLUMN IF NOT EXISTS matter_id UUID REFERENCES matters(id) ON DELETE CASCADE;

-- Backfill matter_id from thread_id -> chat_threads.matter_id
UPDATE facts f
SET matter_id = ct.matter_id
FROM chat_threads ct
WHERE f.thread_id = ct.id
  AND f.matter_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_facts_matter ON facts(matter_id);

-- =============================================================================
-- 2. Report Templates (admin-defined templates with preset sections)
-- =============================================================================

CREATE TABLE IF NOT EXISTS report_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  description TEXT,
  default_sections JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 3. Reports (each matter can have multiple reports)
-- =============================================================================

CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  matter_id UUID NOT NULL REFERENCES matters(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  template_code TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'in_progress', 'complete', 'archived')),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_matter ON reports(matter_id);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);

-- =============================================================================
-- 4. Report Sections (sections within a report)
-- =============================================================================

CREATE TABLE IF NOT EXISTS report_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  display_name TEXT NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 0,
  prose TEXT,
  prose_generated_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_report_sections_report ON report_sections(report_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_report_sections_code ON report_sections(report_id, code);

-- =============================================================================
-- 5. Fact-Section Assignments (M:N relationship)
-- =============================================================================

CREATE TABLE IF NOT EXISTS fact_section_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fact_id UUID NOT NULL REFERENCES facts(id) ON DELETE CASCADE,
  section_id UUID NOT NULL REFERENCES report_sections(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(fact_id, section_id)
);

CREATE INDEX IF NOT EXISTS idx_fact_section_fact ON fact_section_assignments(fact_id);
CREATE INDEX IF NOT EXISTS idx_fact_section_section ON fact_section_assignments(section_id);

-- =============================================================================
-- 6. Seed default report template
-- =============================================================================

INSERT INTO report_templates (code, display_name, description, default_sections)
VALUES (
  'medicolegal-standard',
  'Medicolegal Report',
  'Standard medicolegal report template with common sections',
  '[
    {"code": "summary", "display_name": "Summary", "display_order": 1},
    {"code": "initial-treatment", "display_name": "Initial Treatment", "display_order": 2},
    {"code": "past-medical-history", "display_name": "Past Medical History", "display_order": 3},
    {"code": "chronology", "display_name": "Chronology", "display_order": 4}
  ]'::jsonb
)
ON CONFLICT (code) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  description = EXCLUDED.description,
  default_sections = EXCLUDED.default_sections,
  updated_at = NOW();

-- =============================================================================
-- 7. Create default reports for all existing matters
-- =============================================================================

-- Insert a report for each existing matter that doesn't have one
INSERT INTO reports (matter_id, title, template_code, status)
SELECT 
  m.id,
  'Medicolegal Report',
  'medicolegal-standard',
  'draft'
FROM matters m
WHERE NOT EXISTS (
  SELECT 1 FROM reports r WHERE r.matter_id = m.id
);

-- Create sections for each new report based on template
INSERT INTO report_sections (report_id, code, display_name, display_order)
SELECT 
  r.id,
  section->>'code',
  section->>'display_name',
  (section->>'display_order')::integer
FROM reports r
CROSS JOIN LATERAL jsonb_array_elements(
  (SELECT default_sections FROM report_templates WHERE code = 'medicolegal-standard')
) AS section
WHERE NOT EXISTS (
  SELECT 1 FROM report_sections rs WHERE rs.report_id = r.id
);

-- =============================================================================
-- 8. Function to auto-create report when matter is created
-- =============================================================================

CREATE OR REPLACE FUNCTION create_default_report_for_matter()
RETURNS TRIGGER AS $$
DECLARE
  new_report_id UUID;
  template_sections JSONB;
BEGIN
  -- Get default template sections
  SELECT default_sections INTO template_sections
  FROM report_templates
  WHERE code = 'medicolegal-standard';

  -- Create report
  INSERT INTO reports (matter_id, title, template_code, status)
  VALUES (NEW.id, 'Medicolegal Report', 'medicolegal-standard', 'draft')
  RETURNING id INTO new_report_id;

  -- Create sections from template
  INSERT INTO report_sections (report_id, code, display_name, display_order)
  SELECT 
    new_report_id,
    section->>'code',
    section->>'display_name',
    (section->>'display_order')::integer
  FROM jsonb_array_elements(template_sections) AS section;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger (drop first if exists)
DROP TRIGGER IF EXISTS trigger_create_default_report ON matters;
CREATE TRIGGER trigger_create_default_report
  AFTER INSERT ON matters
  FOR EACH ROW
  EXECUTE FUNCTION create_default_report_for_matter();

COMMIT;
