-- 028_ragorch_model_settings.sql
-- Add model selection columns to rag_settings for configurable fallback chains

BEGIN;

-- Add model selection columns for each fallback chain
ALTER TABLE rag_settings
  ADD COLUMN IF NOT EXISTS classification_model_primary VARCHAR(100) DEFAULT 'qwen/qwen3-vl-8b-instruct',
  ADD COLUMN IF NOT EXISTS classification_model_secondary VARCHAR(100) DEFAULT 'qwen/qwen3-vl-32b-instruct',
  ADD COLUMN IF NOT EXISTS classification_model_tertiary VARCHAR(100) DEFAULT 'google/gemini-3-flash',

  ADD COLUMN IF NOT EXISTS markdown_model_primary VARCHAR(100) DEFAULT 'qwen/qwen3-vl-8b-instruct',
  ADD COLUMN IF NOT EXISTS markdown_model_secondary VARCHAR(100) DEFAULT 'google/gemini-3-flash',
  ADD COLUMN IF NOT EXISTS markdown_model_tertiary VARCHAR(100) DEFAULT 'openai/gpt-5.1-mini',

  ADD COLUMN IF NOT EXISTS description_model_primary VARCHAR(100) DEFAULT 'google/gemini-3-flash',
  ADD COLUMN IF NOT EXISTS description_model_secondary VARCHAR(100) DEFAULT 'openai/gpt-5.2-mini',
  ADD COLUMN IF NOT EXISTS description_model_tertiary VARCHAR(100) DEFAULT 'qwen/qwen3-vl-32b-instruct',

  ADD COLUMN IF NOT EXISTS ocr_model_primary VARCHAR(100) DEFAULT 'qwen/qwen3-vl-32b-instruct',
  ADD COLUMN IF NOT EXISTS ocr_model_secondary VARCHAR(100) DEFAULT 'google/gemini-3-flash',
  ADD COLUMN IF NOT EXISTS ocr_model_tertiary VARCHAR(100) DEFAULT 'meta-llama/llama-4-maverick',

  ADD COLUMN IF NOT EXISTS embedding_model_primary VARCHAR(100) DEFAULT 'text-embedding-3-small',
  ADD COLUMN IF NOT EXISTS embedding_model_secondary VARCHAR(100) DEFAULT 'openai/text-embedding-3-small',

  ADD COLUMN IF NOT EXISTS ocr_backend VARCHAR(20) DEFAULT 'paddle',
  ADD COLUMN IF NOT EXISTS similarity_threshold NUMERIC(3,2) DEFAULT 0.60;

COMMIT;
