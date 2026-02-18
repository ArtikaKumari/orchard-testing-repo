-- 053_sheldon_search_settings.sql
-- Seed searchQueries and maxPages into settings JSONB for Sheldon task definitions.
-- These drive semantic search page retrieval in Sheldon task execution.

BEGIN;

-- 1. Client Background
UPDATE task_definitions
SET settings = jsonb_build_object(
  'maxPages', 30,
  'searchQueries', jsonb_build_array(
    'personal demographics',
    'date of birth',
    'marital status',
    'country of birth',
    'living situation',
    'employment history',
    'employer job role',
    'education qualifications',
    'dependants children',
    'language interpreter',
    'social history'
  )
)
WHERE code = 'client-background';

-- 2. Past Medical History
UPDATE task_definitions
SET settings = jsonb_build_object(
  'maxPages', 40,
  'searchQueries', jsonb_build_array(
    'past medical history',
    'prior injury',
    'pre-existing condition',
    'chronic condition',
    'previous surgery',
    'medication history',
    'previous treatment',
    'musculoskeletal history',
    'mental health history',
    'previous claim',
    'WorkCover TAC'
  )
)
WHERE code = 'past-medical-history';

-- 3. Initial & Subsequent Treatment
UPDATE task_definitions
SET settings = jsonb_build_object(
  'maxPages', 80,
  'searchQueries', jsonb_build_array(
    'emergency presentation',
    'initial examination',
    'GP consultation',
    'specialist referral',
    'surgical procedure',
    'physiotherapy treatment',
    'rehabilitation program',
    'imaging investigation',
    'medication prescribed',
    'treatment progress',
    'symptoms reported',
    'clinical findings',
    'discharge summary',
    'allied health',
    'prognosis recovery'
  )
)
WHERE code = 'initial-treatment';

-- 4. Radiology Report Summary
UPDATE task_definitions
SET settings = jsonb_build_object(
  'maxPages', 30,
  'searchQueries', jsonb_build_array(
    'radiology report',
    'MRI findings',
    'CT scan',
    'x-ray findings',
    'ultrasound report',
    'disc pathology',
    'fracture finding',
    'degenerative changes',
    'bone scan',
    'nerve conduction'
  )
)
WHERE code = 'radiology-summary';

-- 5. Summary of Medical Reports
UPDATE task_definitions
SET settings = jsonb_build_object(
  'maxPages', 60,
  'searchQueries', jsonb_build_array(
    'medicolegal report',
    'independent medical examination',
    'specialist opinion',
    'impairment assessment',
    'whole person impairment',
    'causation opinion',
    'prognosis opinion',
    'work capacity',
    'Medical Panel',
    'diagnosis opinion',
    'AMA Guides'
  )
)
WHERE code = 'medical-reports-summary';

COMMIT;
