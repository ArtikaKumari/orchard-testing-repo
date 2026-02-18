-- 052: Clean up legacy Sheldon task definitions and redundant prompts
-- The legacy -sheldon suffixed tasks are replaced by the new tasks from migration 051.
-- The sheldon_citation_retrieval prompt is no longer needed (native citations).

BEGIN;

-- Delete legacy Sheldon task definitions (replaced by 051 tasks)
DELETE FROM task_definitions WHERE code IN (
  'claimant-background-sheldon',
  'ime-summary-sheldon',
  'initial-treatment-sheldon',
  'past-medical-sheldon',
  'radiology-sheldon'
);

-- Delete redundant prompt (native citations replaced VLM citation retrieval)
DELETE FROM prompts WHERE service = 'agent' AND name = 'sheldon_citation_retrieval';

COMMIT;
