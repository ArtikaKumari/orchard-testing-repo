-- 030_default_vlm_ocr_backend.sql
-- Set VLM-based OCR as the default backend.

BEGIN;

ALTER TABLE rag_settings
  ALTER COLUMN ocr_backend SET DEFAULT 'vlm';

UPDATE rag_settings
  SET ocr_backend = 'vlm'
WHERE ocr_backend IS NULL;

COMMIT;
