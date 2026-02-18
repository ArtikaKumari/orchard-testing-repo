-- 008_task_prompt_split.sql
-- Add default_user_prompt column to task_definitions for the user-facing prompt
-- that can be customised per task run in the workspace.

BEGIN;

-- Add new columns
ALTER TABLE task_definitions
  ADD COLUMN IF NOT EXISTS default_user_prompt TEXT;

-- Populate defaults for existing tasks
UPDATE task_definitions
SET default_user_prompt = 'Generate a detailed medical chronology from the index injury through to one month after first treatment. Focus on diagnoses, treatments, imaging, and consultations.'
WHERE code = 'chronology'
  AND default_user_prompt IS NULL;

UPDATE task_definitions
SET default_user_prompt = 'Produce a high-level summary of this medicolegal document, highlighting key findings and any recommended follow-up actions.'
WHERE code = 'summarise'
  AND default_user_prompt IS NULL;

COMMIT;








