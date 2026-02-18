-- 037_facts_retrieved_pages.sql
-- Add retrieved_pages column to facts table for citation retrieval

BEGIN;

ALTER TABLE facts
ADD COLUMN IF NOT EXISTS retrieved_pages JSONB DEFAULT '[]'::jsonb;

-- Index for potential future queries on retrieved pages
CREATE INDEX IF NOT EXISTS idx_facts_retrieved_pages ON facts USING GIN (retrieved_pages);

COMMIT;
