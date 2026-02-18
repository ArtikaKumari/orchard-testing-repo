-- 035_fact_queries_table.sql
-- Fact-query definitions for deterministic fact extraction

BEGIN;

CREATE TABLE IF NOT EXISTS fact_queries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_code TEXT NOT NULL,        -- e.g., "claimant_background"
  query_code TEXT NOT NULL,          -- e.g., "marital_status"
  display_order INT NOT NULL,        -- ordering within section (1, 2, 3...)
  question TEXT NOT NULL,            -- human-readable: "What is the claimant's marital status?"
  search_terms JSONB NOT NULL,       -- {semantic: [...], keyword: [...]}
  prompt_template TEXT NOT NULL,     -- full agent prompt with placeholders
  output_guidance TEXT,              -- optional hints for response format
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(section_code, query_code)
);

CREATE INDEX IF NOT EXISTS idx_fact_queries_section ON fact_queries(section_code, display_order);

-- Trigger to update updated_at on modification
CREATE OR REPLACE FUNCTION update_fact_queries_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER fact_queries_updated_at
  BEFORE UPDATE ON fact_queries
  FOR EACH ROW
  EXECUTE FUNCTION update_fact_queries_updated_at();

COMMIT;
