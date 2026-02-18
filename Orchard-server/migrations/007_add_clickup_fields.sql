BEGIN;

ALTER TABLE matters
  ADD COLUMN clickup_task_id TEXT,
  ADD COLUMN document_storage_url TEXT,
  ADD COLUMN integration_metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS uq_matters_clickup_task_id
  ON matters(clickup_task_id)
  WHERE clickup_task_id IS NOT NULL;

COMMIT;


