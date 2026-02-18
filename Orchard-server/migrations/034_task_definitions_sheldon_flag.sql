-- 034_task_definitions_sheldon_flag.sql
-- Add is_sheldon flag to task_definitions for Sheldon-specific tasks

BEGIN;

ALTER TABLE task_definitions
  ADD COLUMN IF NOT EXISTS is_sheldon BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_task_definitions_is_sheldon
  ON task_definitions(is_sheldon);

COMMIT;
