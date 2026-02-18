-- 009_matter_level_tasks.sql
-- Refactor task_runs to be associated with matters instead of documents

BEGIN;

-- Add matter_id to task_runs (nullable initially for backfill)
ALTER TABLE task_runs ADD COLUMN IF NOT EXISTS matter_id UUID REFERENCES matters(id) ON DELETE CASCADE;

-- Backfill matter_id from document's matter
UPDATE task_runs tr
SET matter_id = d.matter_id
FROM documents d
WHERE tr.document_id = d.id
  AND tr.matter_id IS NULL;

-- Make matter_id required
ALTER TABLE task_runs ALTER COLUMN matter_id SET NOT NULL;

-- Make document_id nullable (legacy reference, may be null for matter-level tasks)
ALTER TABLE task_runs ALTER COLUMN document_id DROP NOT NULL;

-- Add index for matter queries
CREATE INDEX IF NOT EXISTS idx_task_runs_matter ON task_runs(matter_id);

COMMIT;








