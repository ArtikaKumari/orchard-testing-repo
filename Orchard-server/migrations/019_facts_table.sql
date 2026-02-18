-- 019_facts_table.sql
-- Independent facts storage for expert actions

BEGIN;

CREATE TABLE IF NOT EXISTS facts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
  thread_id UUID NOT NULL REFERENCES chat_threads(id) ON DELETE CASCADE,
  sentence_id TEXT NOT NULL,
  original_text TEXT NOT NULL,
  edited_text TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'removed')),
  reviewed_at TIMESTAMPTZ,
  citations JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_facts_message ON facts(message_id);
CREATE INDEX IF NOT EXISTS idx_facts_thread ON facts(thread_id);
CREATE INDEX IF NOT EXISTS idx_facts_sentence ON facts(sentence_id);

COMMIT;
