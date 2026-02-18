-- 003_add_updated_at.sql
-- Ensure documents table tracks last status updates

ALTER TABLE documents
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

UPDATE documents
SET updated_at = COALESCE(updated_at, processed_at, created_at)
WHERE updated_at IS NULL;
