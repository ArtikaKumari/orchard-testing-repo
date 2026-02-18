-- Migration 043: Standardise sections across all templates
-- Sections are fact-extraction categories, identical for every template.
-- Five sections: Claimant Background, Initial Treatment, Comprehensive Summary,
--                Past Treatment, Radiology Reports

BEGIN;

-- 1. Set the same default_sections on every template
UPDATE report_templates
   SET default_sections = '[
  {"code": "claimant_background",  "display_name": "Claimant Background",  "display_order": 0},
  {"code": "initial_treatment",    "display_name": "Initial Treatment",    "display_order": 1},
  {"code": "comprehensive_summary","display_name": "Comprehensive Summary","display_order": 2},
  {"code": "past_treatment",       "display_name": "Past Treatment",       "display_order": 3},
  {"code": "radiology_reports",    "display_name": "Radiology Reports",    "display_order": 4}
]'::jsonb;

-- 2. Delete orphan section rows (no facts assigned) that aren't in the standard five
DELETE FROM report_sections
 WHERE code NOT IN ('claimant_background','initial_treatment','comprehensive_summary','past_treatment','radiology_reports');

-- 3. Normalise display_order and display_name on remaining sections
UPDATE report_sections SET display_order = 0, display_name = 'Claimant Background'  WHERE code = 'claimant_background';
UPDATE report_sections SET display_order = 1, display_name = 'Initial Treatment'    WHERE code = 'initial_treatment';
UPDATE report_sections SET display_order = 2, display_name = 'Comprehensive Summary' WHERE code = 'comprehensive_summary';
UPDATE report_sections SET display_order = 3, display_name = 'Past Treatment'       WHERE code = 'past_treatment';
UPDATE report_sections SET display_order = 4, display_name = 'Radiology Reports'    WHERE code = 'radiology_reports';

COMMIT;
