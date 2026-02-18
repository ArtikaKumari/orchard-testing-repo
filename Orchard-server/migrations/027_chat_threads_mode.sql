-- 027_chat_threads_mode.sql
-- Add mode column to chat_threads table to separate conversation histories

BEGIN;

ALTER TABLE chat_threads
ADD COLUMN IF NOT EXISTS mode TEXT DEFAULT 'facts';

CREATE INDEX IF NOT EXISTS idx_chat_threads_mode ON chat_threads(mode);

COMMIT;
