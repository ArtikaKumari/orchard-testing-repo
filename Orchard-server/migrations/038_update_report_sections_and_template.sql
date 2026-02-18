-- 038_update_report_sections_and_template.sql
-- Align report section codes to use underscores (matching fact query section codes)
-- Add new sections: claimant_background, comprehensive_summary, past_treatment, radiology_reports

BEGIN;

-- =============================================================================
-- 1. Rename existing section codes in report_sections (hyphen → underscore)
--    Delete old hyphenated rows if underscore versions already exist to avoid
--    unique constraint violations on (report_id, code).
-- =============================================================================

-- Remove old hyphenated rows where the underscore version already exists
DELETE FROM report_sections old
WHERE old.code = 'initial-treatment'
  AND EXISTS (
    SELECT 1 FROM report_sections rs
    WHERE rs.report_id = old.report_id AND rs.code = 'initial_treatment'
  );

DELETE FROM report_sections old
WHERE old.code = 'past-medical-history'
  AND EXISTS (
    SELECT 1 FROM report_sections rs
    WHERE rs.report_id = old.report_id AND rs.code = 'past_medical_history'
  );

-- Rename remaining hyphenated rows
UPDATE report_sections SET code = 'initial_treatment',   display_name = 'Initial Treatment'   WHERE code = 'initial-treatment';
UPDATE report_sections SET code = 'past_medical_history', display_name = 'Past Medical History' WHERE code = 'past-medical-history';

-- =============================================================================
-- 2. Add new sections to existing reports that don't have them yet
-- =============================================================================

-- For each existing report, add the new sections if not already present
INSERT INTO report_sections (report_id, code, display_name, display_order)
SELECT r.id, s.code, s.display_name, s.display_order
FROM reports r
CROSS JOIN (VALUES
  ('claimant_background',    'Claimant Background',    0),
  ('comprehensive_summary',  'Comprehensive Summary',  5),
  ('past_treatment',         'Past Treatment',         6),
  ('radiology_reports',      'Radiology Reports',      7)
) AS s(code, display_name, display_order)
WHERE NOT EXISTS (
  SELECT 1 FROM report_sections rs
  WHERE rs.report_id = r.id AND rs.code = s.code
);

-- =============================================================================
-- 3. Update the report template default_sections to include all sections
-- =============================================================================

UPDATE report_templates
SET default_sections = '[
  {"code": "claimant_background",    "display_name": "Claimant Background",    "display_order": 0},
  {"code": "summary",                "display_name": "Summary",                "display_order": 1},
  {"code": "initial_treatment",      "display_name": "Initial Treatment",      "display_order": 2},
  {"code": "past_medical_history",   "display_name": "Past Medical History",   "display_order": 3},
  {"code": "chronology",             "display_name": "Chronology",             "display_order": 4},
  {"code": "comprehensive_summary",  "display_name": "Comprehensive Summary",  "display_order": 5},
  {"code": "past_treatment",         "display_name": "Past Treatment",         "display_order": 6},
  {"code": "radiology_reports",      "display_name": "Radiology Reports",      "display_order": 7}
]'::jsonb,
updated_at = NOW()
WHERE code = 'medicolegal-standard';

COMMIT;
