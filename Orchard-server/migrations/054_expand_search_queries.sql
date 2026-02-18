-- 054_expand_search_queries.sql
-- Expand search queries for Sheldon tasks, particularly Initial & Subsequent Treatment.
-- The original 15 queries for initial-treatment were too abstract, missing routine clinical
-- notes, specific treatment modalities, visit/encounter language, and document type terms.

BEGIN;

-- 1. Client Background — minor additions (licences, interpreter needs)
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
    'social history',
    'driver licence qualification'
  )
)
WHERE code = 'client-background';

-- 2. Past Medical History — add public liability, allergy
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
    'WorkCover TAC',
    'public liability claim',
    'allergy adverse reaction'
  )
)
WHERE code = 'past-medical-history';

-- 3. Initial & Subsequent Treatment — MAJOR EXPANSION
-- Strategy: cover every document type and clinical encounter category
-- from the original MML prompt's 14 document classification types,
-- plus treatment modalities, clinical note language, and visit terminology.
UPDATE task_definitions
SET settings = jsonb_build_object(
  'maxPages', 80,
  'searchQueries', jsonb_build_array(
    -- Hospital / ED
    'emergency department presentation',
    'hospital admission',
    'discharge summary',
    'post-operative care',

    -- Operations / procedures
    'surgical procedure operation',
    'arthroscopy fixation repair',
    'injection cortisone nerve block',

    -- GP encounters
    'GP consultation presenting complaint',
    'general practitioner review follow-up',
    'management plan treatment prescribed',
    'certificate of capacity WorkCover',

    -- Specialist encounters
    'specialist consultation orthopaedic',
    'specialist review assessment',
    'referral letter',

    -- Allied health
    'physiotherapy treatment mobilisation',
    'occupational therapy rehabilitation',
    'psychology counselling mental health',
    'hydrotherapy exercise physiology',
    'pain management program',

    -- Clinical note language (how records actually read)
    'presenting complaint examination findings',
    'subjective symptoms reported',
    'on examination clinical findings',
    'impression diagnosis assessment',
    'treatment plan recommendations',

    -- Radiology (as treatment context)
    'imaging investigation MRI CT x-ray',

    -- Medications
    'medication prescribed commenced changed',

    -- Progress and review language
    'progress notes clinical review',
    'follow-up reassessment ongoing',
    'symptoms improving worsening unchanged',

    -- Temporal clustering terms
    'attended appointments sessions between',
    'ongoing treatment regular review'
  )
)
WHERE code = 'initial-treatment';

-- 4. Radiology Report Summary — add DEXA and PET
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
    'nerve conduction study',
    'DEXA bone density'
  )
)
WHERE code = 'radiology-summary';

-- 5. Summary of Medical Reports — add future treatment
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
    'AMA Guides',
    'future treatment recommendations'
  )
)
WHERE code = 'medical-reports-summary';

COMMIT;
