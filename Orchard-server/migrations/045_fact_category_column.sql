-- Migration 045: Add category column to facts
-- Fact categories are a first-class concept, separate from report sections.
-- Categories: claimant_background, initial_treatment, comprehensive_summary,
--             past_treatment, radiology_reports

BEGIN;

ALTER TABLE facts ADD COLUMN category TEXT;

-- Backfill from sentence_id (format: fq-{category}-{query_code}-{index})
UPDATE facts SET category = 'claimant_background'  WHERE sentence_id LIKE 'fq-claimant_background-%';
UPDATE facts SET category = 'initial_treatment'    WHERE sentence_id LIKE 'fq-initial_treatment-%';
UPDATE facts SET category = 'comprehensive_summary' WHERE sentence_id LIKE 'fq-comprehensive_summary-%';
UPDATE facts SET category = 'past_treatment'       WHERE sentence_id LIKE 'fq-past_treatment-%';
UPDATE facts SET category = 'radiology_reports'    WHERE sentence_id LIKE 'fq-radiology_reports-%';

CREATE INDEX idx_facts_category ON facts (category) WHERE category IS NOT NULL;

COMMIT;
