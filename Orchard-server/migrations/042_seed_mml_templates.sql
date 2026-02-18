-- Migration 042: Seed all 5 MML templates with field definitions and sections
-- Replaces the old medicolegal-standard with mlr-ime and adds 4 new templates

BEGIN;

-- =============================================================================
-- 1. Rename medicolegal-standard → mlr-ime
-- =============================================================================

UPDATE report_templates
   SET code = 'mlr-ime',
       display_name = 'MLR Standard IME'
 WHERE code = 'medicolegal-standard';

UPDATE reports
   SET template_code = 'mlr-ime'
 WHERE template_code = 'medicolegal-standard';

UPDATE template_field_definitions
   SET template_code = 'mlr-ime'
 WHERE template_code = 'medicolegal-standard';

-- =============================================================================
-- 2. Update mlr-ime default_sections
-- =============================================================================

UPDATE report_templates
   SET default_sections = '[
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
]'::jsonb
 WHERE code = 'mlr-ime';

-- =============================================================================
-- 3. Replace mlr-ime field definitions
-- =============================================================================

DELETE FROM template_field_definitions WHERE template_code = 'mlr-ime';

INSERT INTO template_field_definitions (template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required) VALUES
-- Matter Details
('mlr-ime', 'important',          'textarea', 'Important Notes',       1,  'Matter Details',     NULL, 'Deadline, fee limits, or other conditions from LOI', false),
('mlr-ime', 'lawyer_name',        'text',     'Lawyer Name',           2,  'Matter Details',     NULL, 'e.g. Mr John Smith', true),
('mlr-ime', 'law_firm',           'text',     'Law Firm',              3,  'Matter Details',     NULL, 'e.g. Maurice Blackburn Lawyers', true),
('mlr-ime', 'law_firm_address',   'textarea', 'Law Firm Address',      4,  'Matter Details',     NULL, '123 Main St\nMelbourne\nVIC 3000', false),
('mlr-ime', 'lawyers_reference',  'text',     'Lawyer''s Reference',   5,  'Matter Details',     NULL, NULL, false),
-- Report Details
('mlr-ime', 'report_type',        'select',   'Report Type',           10, 'Report Details',     '["Independent","Joint","Supplementary"]', NULL, true),
('mlr-ime', 'doctor_name',        'text',     'Doctor Name',           11, 'Report Details',     NULL, 'e.g. Ash Moaveni', true),
('mlr-ime', 'doctor_role',        'text',     'Doctor Role',           12, 'Report Details',     NULL, 'e.g. Consultant Orthopaedic Surgeon', true),
('mlr-ime', 'user_profile',       'textarea', 'Expert Profile',        13, 'Report Details',     NULL, 'Qualifications and professional profile paragraph', false),
-- Claimant Details
('mlr-ime', 'claimant_title',     'select',   'Title',                 20, 'Claimant Details',   '["Mr","Ms","Mrs","Mstr","Miss","Dr"]', NULL, true),
('mlr-ime', 'claimant_name',      'text',     'Full Name',             21, 'Claimant Details',   NULL, 'e.g. John Smith', true),
('mlr-ime', 'claimant_last_name', 'text',     'Last Name',             22, 'Claimant Details',   NULL, 'e.g. Smith', true),
('mlr-ime', 'dob',                'date',     'Date of Birth',         23, 'Claimant Details',   NULL, NULL, true),
('mlr-ime', 'age',                'text',     'Age',                   24, 'Claimant Details',   NULL, NULL, false),
('mlr-ime', 'hand_dominance',     'select',   'Hand Dominance',        25, 'Claimant Details',   '["Right","Left"]', NULL, false),
('mlr-ime', 'pronoun',            'select',   'Pronoun',               26, 'Claimant Details',   '["He","She","They"]', NULL, false),
('mlr-ime', 'possessive_pronoun', 'select',   'Possessive Pronoun',    27, 'Claimant Details',   '["his","her","their"]', NULL, false),
('mlr-ime', 'occupation',         'text',     'Occupation at Injury',  28, 'Claimant Details',   NULL, NULL, false),
('mlr-ime', 'employer',           'text',     'Employer',              29, 'Claimant Details',   NULL, NULL, false),
-- Injury Details
('mlr-ime', 'injury_date',        'text',     'Date of Injury',        30, 'Injury Details',     NULL, 'DD Month YYYY (or range/multiple)', true),
-- Assessment Details
('mlr-ime', 'assessment_date',    'date',     'Assessment Date',       40, 'Assessment Details',  NULL, NULL, true),
('mlr-ime', 'assessment_place',   'text',     'Place of Assessment',   41, 'Assessment Details',  NULL, 'e.g. Suite 48, 166 Gipps St, East Melbourne', false),
('mlr-ime', 'assessment_mode',    'select',   'Mode of Assessment',    42, 'Assessment Details',  '["In-Person","Videoconference","Phonecall"]', NULL, true),
-- Documentation
('mlr-ime', 'index',              'textarea', 'Document Index',        50, 'Documentation',       NULL, 'List of documents from the brief', false),
-- Questions
('mlr-ime', 'questions',          'question_list', 'Questions from LOI', 60, 'Questions',         NULL, NULL, false);

-- =============================================================================
-- 4. Create MLR Med Neg template
-- =============================================================================

INSERT INTO report_templates (code, display_name, default_sections) VALUES
('mlr-med-neg', 'MLR Medical Negligence', '[
  {"code": "documentation",               "display_name": "Documentation",                      "display_order": 0},
  {"code": "mechanism_of_injury",         "display_name": "Mechanism of Injury",                "display_order": 1},
  {"code": "initial_subsequent_treatment","display_name": "Initial and Subsequent Treatment",   "display_order": 2},
  {"code": "investigations",              "display_name": "Investigations",                     "display_order": 3},
  {"code": "questions_section",           "display_name": "Questions",                          "display_order": 4}
]'::jsonb);

INSERT INTO template_field_definitions (template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required) VALUES
('mlr-med-neg', 'lawyer_name',        'text',     'Lawyer Name',           2,  'Matter Details',     NULL, NULL, true),
('mlr-med-neg', 'law_firm',           'text',     'Law Firm',              3,  'Matter Details',     NULL, NULL, true),
('mlr-med-neg', 'law_firm_address',   'textarea', 'Law Firm Address',      4,  'Matter Details',     NULL, NULL, false),
('mlr-med-neg', 'lawyers_reference',  'text',     'Lawyer''s Reference',   5,  'Matter Details',     NULL, NULL, false),
('mlr-med-neg', 'doctor_name',        'text',     'Doctor Name',           11, 'Report Details',     NULL, NULL, true),
('mlr-med-neg', 'doctor_role',        'text',     'Doctor Role',           12, 'Report Details',     NULL, NULL, true),
('mlr-med-neg', 'user_profile',       'textarea', 'Expert Profile',        13, 'Report Details',     NULL, NULL, false),
('mlr-med-neg', 'claimant_title',     'select',   'Title',                 20, 'Claimant Details',   '["Mr","Ms","Mrs","Mstr","Miss","Dr"]', NULL, true),
('mlr-med-neg', 'claimant_name',      'text',     'Full Name',             21, 'Claimant Details',   NULL, NULL, true),
('mlr-med-neg', 'claimant_last_name', 'text',     'Last Name',             22, 'Claimant Details',   NULL, NULL, true),
('mlr-med-neg', 'dob',                'date',     'Date of Birth',         23, 'Claimant Details',   NULL, NULL, true),
('mlr-med-neg', 'injury_date',        'text',     'Date of Injury',        30, 'Injury Details',     NULL, NULL, true),
('mlr-med-neg', 'assessment_date',    'date',     'Assessment Date',       40, 'Assessment Details',  NULL, NULL, true),
('mlr-med-neg', 'index',              'textarea', 'Document Index',        50, 'Documentation',       NULL, NULL, false),
('mlr-med-neg', 'questions',          'question_list', 'Questions from LOI', 60, 'Questions',         NULL, NULL, false);

-- =============================================================================
-- 5. Create MLR Re-Exam template
-- =============================================================================

INSERT INTO report_templates (code, display_name, default_sections) VALUES
('mlr-re-exam', 'MLR Re-Examination', '[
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
]'::jsonb);

INSERT INTO template_field_definitions (template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required) VALUES
('mlr-re-exam', 'lawyer_name',        'text',     'Lawyer Name',              2,  'Matter Details',     NULL, NULL, true),
('mlr-re-exam', 'law_firm',           'text',     'Law Firm',                 3,  'Matter Details',     NULL, NULL, true),
('mlr-re-exam', 'law_firm_address',   'textarea', 'Law Firm Address',         4,  'Matter Details',     NULL, NULL, false),
('mlr-re-exam', 'lawyers_reference',  'text',     'Lawyer''s Reference',      5,  'Matter Details',     NULL, NULL, false),
('mlr-re-exam', 'loi_date',           'date',     'Date of LOI',              6,  'Matter Details',     NULL, NULL, false),
('mlr-re-exam', 'report_type',        'select',   'Report Type',              10, 'Report Details',     '["Independent","Joint","Supplementary"]', NULL, true),
('mlr-re-exam', 'doctor_name',        'text',     'Doctor Name',              11, 'Report Details',     NULL, NULL, true),
('mlr-re-exam', 'doctor_role',        'text',     'Doctor Role',              12, 'Report Details',     NULL, NULL, true),
('mlr-re-exam', 'user_profile',       'textarea', 'Expert Profile',           13, 'Report Details',     NULL, NULL, false),
('mlr-re-exam', 'initial_report_date','date',     'Date of Initial Report',   14, 'Report Details',     NULL, NULL, false),
('mlr-re-exam', 'claimant_title',     'select',   'Title',                    20, 'Claimant Details',   '["Mr","Ms","Mrs","Mstr","Miss","Dr"]', NULL, true),
('mlr-re-exam', 'claimant_name',      'text',     'Full Name',                21, 'Claimant Details',   NULL, NULL, true),
('mlr-re-exam', 'claimant_last_name', 'text',     'Last Name',                22, 'Claimant Details',   NULL, NULL, true),
('mlr-re-exam', 'dob',                'date',     'Date of Birth',            23, 'Claimant Details',   NULL, NULL, true),
('mlr-re-exam', 'hand_dominance',     'select',   'Hand Dominance',           25, 'Claimant Details',   '["Right","Left"]', NULL, false),
('mlr-re-exam', 'pronoun',            'select',   'Pronoun',                  26, 'Claimant Details',   '["He","She","They"]', NULL, false),
('mlr-re-exam', 'possessive_pronoun', 'select',   'Possessive Pronoun',       27, 'Claimant Details',   '["his","her","their"]', NULL, false),
('mlr-re-exam', 'tac_claim_number',   'text',     'TAC Claim Number',         28, 'Claimant Details',   NULL, NULL, false),
('mlr-re-exam', 'injury_date',        'text',     'Date of Injury',           30, 'Injury Details',     NULL, NULL, true),
('mlr-re-exam', 'assessment_date',    'date',     'Assessment Date',          40, 'Assessment Details',  NULL, NULL, true),
('mlr-re-exam', 'assessment_place',   'text',     'Place of Assessment',      41, 'Assessment Details',  NULL, NULL, false),
('mlr-re-exam', 'assessment_mode',    'select',   'Mode of Assessment',       42, 'Assessment Details',  '["In-Person","Videoconference","Phonecall"]', NULL, true),
('mlr-re-exam', 'index',              'textarea', 'Document Index',           50, 'Documentation',       NULL, NULL, false),
('mlr-re-exam', 'questions',          'question_list', 'Questions from LOI',   60, 'Questions',          NULL, NULL, false);

-- =============================================================================
-- 6. Create MLR TAC/JME template
-- =============================================================================

INSERT INTO report_templates (code, display_name, default_sections) VALUES
('mlr-tac-jme', 'MLR TAC / Joint Medical', '[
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
]'::jsonb);

INSERT INTO template_field_definitions (template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required) VALUES
('mlr-tac-jme', 'important',          'textarea', 'Important Notes',          1,  'Matter Details',     NULL, NULL, false),
('mlr-tac-jme', 'lawyer_name',        'text',     'Lawyer Name',              2,  'Matter Details',     NULL, NULL, true),
('mlr-tac-jme', 'law_firm',           'text',     'Law Firm',                 3,  'Matter Details',     NULL, NULL, true),
('mlr-tac-jme', 'law_firm_address',   'textarea', 'Law Firm Address',         4,  'Matter Details',     NULL, NULL, false),
('mlr-tac-jme', 'lawyers_reference',  'text',     'Lawyer''s Reference',      5,  'Matter Details',     NULL, NULL, false),
('mlr-tac-jme', 'report_type',        'select',   'Report Type',              10, 'Report Details',     '["Independent","Joint","Supplementary"]', NULL, true),
('mlr-tac-jme', 'doctor_name',        'text',     'Doctor Name',              11, 'Report Details',     NULL, NULL, true),
('mlr-tac-jme', 'doctor_role',        'text',     'Doctor Role',              12, 'Report Details',     NULL, NULL, true),
('mlr-tac-jme', 'user_profile',       'textarea', 'Expert Profile',           13, 'Report Details',     NULL, NULL, false),
('mlr-tac-jme', 'claimant_title',     'select',   'Title',                    20, 'Claimant Details',   '["Mr","Ms","Mrs","Mstr","Miss","Dr"]', NULL, true),
('mlr-tac-jme', 'claimant_name',      'text',     'Full Name',               21, 'Claimant Details',   NULL, NULL, true),
('mlr-tac-jme', 'claimant_last_name', 'text',     'Last Name',               22, 'Claimant Details',   NULL, NULL, true),
('mlr-tac-jme', 'dob',                'date',     'Date of Birth',           23, 'Claimant Details',   NULL, NULL, true),
('mlr-tac-jme', 'age',                'text',     'Age',                     24, 'Claimant Details',   NULL, NULL, false),
('mlr-tac-jme', 'hand_dominance',     'select',   'Hand Dominance',          25, 'Claimant Details',   '["Right","Left"]', NULL, false),
('mlr-tac-jme', 'pronoun',            'select',   'Pronoun',                 26, 'Claimant Details',   '["He","She","They"]', NULL, false),
('mlr-tac-jme', 'possessive_pronoun', 'select',   'Possessive Pronoun',      27, 'Claimant Details',   '["his","her","their"]', NULL, false),
('mlr-tac-jme', 'tac_claim_number',   'text',     'TAC Claim Number',        28, 'Claimant Details',   NULL, NULL, false),
('mlr-tac-jme', 'injury_date',        'text',     'Date of Injury',          30, 'Injury Details',     NULL, NULL, true),
('mlr-tac-jme', 'assessment_date',    'date',     'Assessment Date',         40, 'Assessment Details',  NULL, NULL, true),
('mlr-tac-jme', 'assessment_place',   'text',     'Place of Assessment',     41, 'Assessment Details',  NULL, NULL, false),
('mlr-tac-jme', 'assessment_mode',    'select',   'Mode of Assessment',      42, 'Assessment Details',  '["In-Person","Videoconference","Phonecall"]', NULL, true),
('mlr-tac-jme', 'index',              'textarea', 'Document Index',          50, 'Documentation',       NULL, NULL, false),
('mlr-tac-jme', 'questions',          'question_list', 'Questions from LOI',  60, 'Questions',          NULL, NULL, false);

-- =============================================================================
-- 7. Create Supplementary MLR template
-- =============================================================================

INSERT INTO report_templates (code, display_name, default_sections) VALUES
('mlr-supplementary', 'MLR Supplementary Report', '[
  {"code": "preamble",                    "display_name": "Preamble",                           "display_order": 0},
  {"code": "documentation",               "display_name": "Documentation",                      "display_order": 1},
  {"code": "medical_reports_summary",     "display_name": "Summary of Relevant Medical Reports","display_order": 2},
  {"code": "updated_medical_history",     "display_name": "Updated Medical History",            "display_order": 3},
  {"code": "investigations",              "display_name": "Investigations",                     "display_order": 4},
  {"code": "questions_section",           "display_name": "Questions",                          "display_order": 5}
]'::jsonb);

INSERT INTO template_field_definitions (template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required) VALUES
('mlr-supplementary', 'lawyer_name',              'text',     'Lawyer Name',              2,  'Matter Details',     NULL, NULL, true),
('mlr-supplementary', 'law_firm',                 'text',     'Law Firm',                 3,  'Matter Details',     NULL, NULL, true),
('mlr-supplementary', 'law_firm_address',         'textarea', 'Law Firm Address',         4,  'Matter Details',     NULL, NULL, false),
('mlr-supplementary', 'lawyers_reference',        'text',     'Lawyer''s Reference',      5,  'Matter Details',     NULL, NULL, false),
('mlr-supplementary', 'loi_request_date',         'date',     'LOI Request Date',         6,  'Matter Details',     NULL, NULL, false),
('mlr-supplementary', 'doctor_name',              'text',     'Doctor Name',              11, 'Report Details',     NULL, NULL, true),
('mlr-supplementary', 'doctor_role',              'text',     'Doctor Role',              12, 'Report Details',     NULL, NULL, true),
('mlr-supplementary', 'previous_assessment_date', 'date',     'Previous Assessment Date', 14, 'Report Details',     NULL, NULL, false),
('mlr-supplementary', 'claimant_title',           'select',   'Title',                    20, 'Claimant Details',   '["Mr","Ms","Mrs","Mstr","Miss","Dr"]', NULL, true),
('mlr-supplementary', 'claimant_name',            'text',     'Full Name',                21, 'Claimant Details',   NULL, NULL, true),
('mlr-supplementary', 'claimant_last_name',       'text',     'Last Name',                22, 'Claimant Details',   NULL, NULL, true),
('mlr-supplementary', 'dob',                      'date',     'Date of Birth',            23, 'Claimant Details',   NULL, NULL, true),
('mlr-supplementary', 'age',                      'text',     'Age',                      24, 'Claimant Details',   NULL, NULL, false),
('mlr-supplementary', 'hand_dominance',           'select',   'Hand Dominance',           25, 'Claimant Details',   '["Right","Left"]', NULL, false),
('mlr-supplementary', 'tac_claim_number',         'text',     'TAC Claim Number',         28, 'Claimant Details',   NULL, NULL, false),
('mlr-supplementary', 'injury_date',              'text',     'Date of Injury',           30, 'Injury Details',     NULL, NULL, false),
('mlr-supplementary', 'assessment_date',          'date',     'Date of Report',           40, 'Assessment Details',  NULL, NULL, false),
('mlr-supplementary', 'questions',                'question_list', 'Questions from LOI',  60, 'Questions',          NULL, NULL, false);

-- =============================================================================
-- 8. Clean up test template if exists
-- =============================================================================

DELETE FROM template_field_definitions WHERE template_code = 'test-1';
DELETE FROM report_templates WHERE code = 'test-1';

COMMIT;
