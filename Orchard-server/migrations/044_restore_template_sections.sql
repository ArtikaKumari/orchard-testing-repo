-- Migration 044: Restore template-specific sections
-- Migration 043 incorrectly standardised all templates to 5 sections.
-- Report sections are template-specific; fact extraction categories are separate.

BEGIN;

-- 1. Restore per-template default_sections

UPDATE report_templates SET default_sections = '[
  {"code": "reason_for_referral",         "display_name": "Reason for Referral",                "display_order": 0},
  {"code": "documentation",               "display_name": "Documentation",                      "display_order": 1},
  {"code": "medical_reports_summary",     "display_name": "Summary of Relevant Medical Reports","display_order": 2},
  {"code": "claimant_background",         "display_name": "Your Client''s Background",          "display_order": 3},
  {"code": "education",                   "display_name": "Education",                          "display_order": 4},
  {"code": "previous_work_history",       "display_name": "Previous Work History",              "display_order": 5},
  {"code": "past_medical_history",        "display_name": "Past Medical History",                "display_order": 6},
  {"code": "pre_injury_employment",       "display_name": "Description of Pre-Injury Employment","display_order": 7},
  {"code": "mechanism_of_injury",         "display_name": "Mechanism of Injury",                "display_order": 8},
  {"code": "initial_subsequent_treatment","display_name": "Initial and Subsequent Treatment",   "display_order": 9},
  {"code": "current_treatment",           "display_name": "Current Treatment",                  "display_order": 10},
  {"code": "current_medication",          "display_name": "Current Medication",                 "display_order": 11},
  {"code": "return_to_work",              "display_name": "Return to Work",                     "display_order": 12},
  {"code": "current_symptoms",            "display_name": "Current Symptoms",                   "display_order": 13},
  {"code": "activities_of_daily_living",  "display_name": "Activities of Daily Living",         "display_order": 14},
  {"code": "functional_assessment",       "display_name": "Functional Assessment",              "display_order": 15},
  {"code": "physical_examination",        "display_name": "Physical Examination",               "display_order": 16},
  {"code": "investigations",              "display_name": "Investigations",                     "display_order": 17},
  {"code": "impairment_assessment",       "display_name": "Impairment Assessment",              "display_order": 18},
  {"code": "questions_section",           "display_name": "Questions",                          "display_order": 19}
]'::jsonb WHERE code = 'mlr-ime';

UPDATE report_templates SET default_sections = '[
  {"code": "documentation",               "display_name": "Documentation",                      "display_order": 0},
  {"code": "mechanism_of_injury",         "display_name": "Mechanism of Injury",                "display_order": 1},
  {"code": "initial_subsequent_treatment","display_name": "Initial and Subsequent Treatment",   "display_order": 2},
  {"code": "investigations",              "display_name": "Investigations",                     "display_order": 3},
  {"code": "questions_section",           "display_name": "Questions",                          "display_order": 4}
]'::jsonb WHERE code = 'mlr-med-neg';

UPDATE report_templates SET default_sections = '[
  {"code": "reason_for_referral",         "display_name": "Reason for Referral",                "display_order": 0},
  {"code": "documentation",               "display_name": "Documentation",                      "display_order": 1},
  {"code": "medical_reports_summary",     "display_name": "Summary of Relevant Medical Reports","display_order": 2},
  {"code": "current_situation",           "display_name": "Current Situation",                  "display_order": 3},
  {"code": "updated_medical_history",     "display_name": "Updated Medical History",            "display_order": 4},
  {"code": "current_treatment",           "display_name": "Current Treatment",                  "display_order": 5},
  {"code": "current_medication",          "display_name": "Current Medication",                 "display_order": 6},
  {"code": "return_to_work",              "display_name": "Return to Work",                     "display_order": 7},
  {"code": "current_symptoms",            "display_name": "Current Symptoms",                   "display_order": 8},
  {"code": "activities_of_daily_living",  "display_name": "Activities of Daily Living",         "display_order": 9},
  {"code": "functional_assessment",       "display_name": "Functional Assessment",              "display_order": 10},
  {"code": "physical_examination",        "display_name": "Physical Examination",               "display_order": 11},
  {"code": "updated_investigations",      "display_name": "Updated Investigations",             "display_order": 12},
  {"code": "impairment_assessment",       "display_name": "Impairment Assessment",              "display_order": 13},
  {"code": "questions_section",           "display_name": "Questions",                          "display_order": 14}
]'::jsonb WHERE code = 'mlr-re-exam';

UPDATE report_templates SET default_sections = '[
  {"code": "reason_for_referral",         "display_name": "Reason for Referral",                "display_order": 0},
  {"code": "documentation",               "display_name": "Documentation",                      "display_order": 1},
  {"code": "medical_reports_summary",     "display_name": "Summary of Relevant Medical Reports","display_order": 2},
  {"code": "claimant_background",         "display_name": "Your Client''s Background",          "display_order": 3},
  {"code": "education",                   "display_name": "Education",                          "display_order": 4},
  {"code": "previous_work_history",       "display_name": "Previous Work History",              "display_order": 5},
  {"code": "past_medical_history",        "display_name": "Past Medical History",                "display_order": 6},
  {"code": "pre_injury_employment",       "display_name": "Description of Pre-Injury Employment","display_order": 7},
  {"code": "mechanism_of_injury",         "display_name": "Mechanism of Injury",                "display_order": 8},
  {"code": "initial_subsequent_treatment","display_name": "Initial and Subsequent Treatment",   "display_order": 9},
  {"code": "current_treatment",           "display_name": "Current Treatment",                  "display_order": 10},
  {"code": "current_medication",          "display_name": "Current Medication",                 "display_order": 11},
  {"code": "return_to_work",              "display_name": "Return to Work",                     "display_order": 12},
  {"code": "current_symptoms",            "display_name": "Current Symptoms",                   "display_order": 13},
  {"code": "activities_of_daily_living",  "display_name": "Activities of Daily Living",         "display_order": 14},
  {"code": "functional_assessment",       "display_name": "Functional Assessment",              "display_order": 15},
  {"code": "physical_examination",        "display_name": "Physical Examination",               "display_order": 16},
  {"code": "investigations",              "display_name": "Investigations",                     "display_order": 17},
  {"code": "impairment_assessment",       "display_name": "Impairment Assessment",              "display_order": 18},
  {"code": "questions_section",           "display_name": "Questions",                          "display_order": 19},
  {"code": "tac_impairment_questionnaire","display_name": "TAC Impairment Questionnaire",       "display_order": 20}
]'::jsonb WHERE code = 'mlr-tac-jme';

UPDATE report_templates SET default_sections = '[
  {"code": "preamble",                    "display_name": "Preamble",                           "display_order": 0},
  {"code": "documentation",               "display_name": "Documentation",                      "display_order": 1},
  {"code": "medical_reports_summary",     "display_name": "Summary of Relevant Medical Reports","display_order": 2},
  {"code": "updated_medical_history",     "display_name": "Updated Medical History",            "display_order": 3},
  {"code": "investigations",              "display_name": "Investigations",                     "display_order": 4},
  {"code": "questions_section",           "display_name": "Questions",                          "display_order": 5}
]'::jsonb WHERE code = 'mlr-supplementary';

-- 2. Re-create missing section rows for existing reports based on their template
-- For each report, insert any sections from its template that don't exist yet
INSERT INTO report_sections (report_id, code, display_name, display_order)
SELECT r.id, sec.code, sec.display_name, sec.display_order
  FROM reports r
  JOIN report_templates t ON t.code = r.template_code
  CROSS JOIN LATERAL jsonb_to_recordset(t.default_sections)
       AS sec(code text, display_name text, display_order int)
 WHERE NOT EXISTS (
   SELECT 1 FROM report_sections rs
    WHERE rs.report_id = r.id AND rs.code = sec.code
 );

-- 3. Update display_order on existing sections to match their template
UPDATE report_sections rs
   SET display_order = sec.display_order,
       display_name  = sec.display_name
  FROM reports r
  JOIN report_templates t ON t.code = r.template_code
  CROSS JOIN LATERAL jsonb_to_recordset(t.default_sections)
       AS sec(code text, display_name text, display_order int)
 WHERE rs.report_id = r.id
   AND rs.code = sec.code;

COMMIT;
