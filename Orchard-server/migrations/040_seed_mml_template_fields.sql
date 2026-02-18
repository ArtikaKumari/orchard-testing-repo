-- 040_seed_mml_template_fields.sql
-- Seed field definitions for the medicolegal-standard template

BEGIN;

-- =============================================================================
-- 1. Insert field definitions for medicolegal-standard
-- =============================================================================

INSERT INTO template_field_definitions (template_code, field_code, field_type, display_name, display_order, group_name, required, placeholder)
VALUES
  -- Matter Details (group 1)
  ('medicolegal-standard', 'lawyer_name',       'text',     'Lawyer Name',        10, 'Matter Details',     true,  'Name of instructing solicitor'),
  ('medicolegal-standard', 'law_firm',          'text',     'Law Firm',           11, 'Matter Details',     false, 'Firm name'),
  ('medicolegal-standard', 'lawyers_reference', 'text',     'Lawyer''s Reference', 12, 'Matter Details',     false, 'Matter/file reference'),

  -- Claimant Details (group 2)
  ('medicolegal-standard', 'claimant_title',    'select',   'Title',              20, 'Claimant Details',   false, NULL),
  ('medicolegal-standard', 'claimant_name',     'text',     'Claimant Name',      21, 'Claimant Details',   true,  'Full name'),
  ('medicolegal-standard', 'claimant_last_name','text',     'Last Name',          22, 'Claimant Details',   false, 'Surname'),
  ('medicolegal-standard', 'dob',              'date',     'Date of Birth',      23, 'Claimant Details',   true,  'DD/MM/YYYY'),
  ('medicolegal-standard', 'age',              'text',     'Age',                24, 'Claimant Details',   false, 'Age at time of assessment'),
  ('medicolegal-standard', 'occupation',       'text',     'Occupation',         25, 'Claimant Details',   false, NULL),
  ('medicolegal-standard', 'hand_dominance',   'select',   'Hand Dominance',     26, 'Claimant Details',   false, NULL),

  -- Injury Details (group 3)
  ('medicolegal-standard', 'injury_date',      'date',     'Date of Injury',     30, 'Injury Details',     true,  'Date of incident'),
  ('medicolegal-standard', 'injury_type',      'text',     'Type of Injury',     31, 'Injury Details',     false, NULL),
  ('medicolegal-standard', 'injury_mechanism', 'textarea', 'Mechanism of Injury', 32, 'Injury Details',     false, 'Brief description of how the injury occurred'),

  -- Assessment Details (group 4)
  ('medicolegal-standard', 'assessment_mode',      'select',   'Mode of Assessment',   40, 'Assessment Details', true,  NULL),
  ('medicolegal-standard', 'assessment_date',      'date',     'Assessment Date',      41, 'Assessment Details', false, NULL),
  ('medicolegal-standard', 'assessment_location',  'text',     'Assessment Location',  42, 'Assessment Details', false, NULL),

  -- Report Details (group 5)
  ('medicolegal-standard', 'report_type',      'select',   'Report Type',        50, 'Report Details',     false, NULL),
  ('medicolegal-standard', 'doctor_name',      'text',     'Doctor Name',        51, 'Report Details',     false, 'Assessing doctor'),
  ('medicolegal-standard', 'doctor_role',      'text',     'Doctor Role',        52, 'Report Details',     false, 'Specialty / title'),

  -- TAC-specific (group 6, only relevant for TAC/JME template but included for flexibility)
  ('medicolegal-standard', 'tac_claim_number', 'text',     'TAC Claim Number',   60, 'TAC Details',        false, NULL),

  -- Questions from LOI (group 7)
  ('medicolegal-standard', 'questions',        'question_list', 'Questions from LOI', 70, 'Questions',     false, NULL)
ON CONFLICT (template_code, field_code) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  display_order = EXCLUDED.display_order,
  group_name = EXCLUDED.group_name,
  required = EXCLUDED.required,
  placeholder = EXCLUDED.placeholder,
  updated_at = NOW();

-- =============================================================================
-- 2. Set allowed values for select fields
-- =============================================================================

UPDATE template_field_definitions
SET allowed_values = '["Mr", "Mrs", "Ms", "Miss", "Mx", "Dr", "Prof"]'::jsonb
WHERE template_code = 'medicolegal-standard' AND field_code = 'claimant_title';

UPDATE template_field_definitions
SET allowed_values = '["Right", "Left", "Ambidextrous"]'::jsonb
WHERE template_code = 'medicolegal-standard' AND field_code = 'hand_dominance';

UPDATE template_field_definitions
SET allowed_values = '["In-person", "Telehealth", "Paper-based review"]'::jsonb
WHERE template_code = 'medicolegal-standard' AND field_code = 'assessment_mode';

UPDATE template_field_definitions
SET allowed_values = '["IME", "Medical Negligence", "TAC/JME", "Re-examination", "Supplementary"]'::jsonb
WHERE template_code = 'medicolegal-standard' AND field_code = 'report_type';

-- =============================================================================
-- 3. Backfill field values for existing reports
-- =============================================================================

INSERT INTO report_field_values (report_id, field_code, value, source)
SELECT
  r.id,
  tfd.field_code,
  NULL,
  'manual'
FROM reports r
JOIN template_field_definitions tfd ON tfd.template_code = r.template_code
WHERE tfd.field_type != 'content_section'
  AND NOT EXISTS (
    SELECT 1 FROM report_field_values rfv
    WHERE rfv.report_id = r.id AND rfv.field_code = tfd.field_code
  )
ON CONFLICT (report_id, field_code) DO NOTHING;

COMMIT;
