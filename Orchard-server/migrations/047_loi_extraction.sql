-- 047_loi_extraction.sql
-- Add canonical LOI tracking to matters table for LOI extraction feature

BEGIN;

ALTER TABLE matters
  ADD COLUMN IF NOT EXISTS canonical_loi_document_id UUID REFERENCES documents(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_matters_canonical_loi
  ON matters(canonical_loi_document_id)
  WHERE canonical_loi_document_id IS NOT NULL;

COMMIT;
