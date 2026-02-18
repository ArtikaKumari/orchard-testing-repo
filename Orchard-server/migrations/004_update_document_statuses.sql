-- 004_update_document_statuses.sql
-- Expand allowed document status values for RAGorch pipeline

ALTER TABLE documents
  DROP CONSTRAINT IF EXISTS documents_status_check;

ALTER TABLE documents
  ADD CONSTRAINT documents_status_check
  CHECK (
    status IN (
      'uploaded',
      'processing',
      'completed',
      'failed',
      'ragorch-processing',
      'ragorch-complete',
      'ragorch-failed'
    )
  );

