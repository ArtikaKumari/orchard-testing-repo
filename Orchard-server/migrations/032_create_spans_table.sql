-- 032_create_spans_table.sql
-- Store globally-unique span records for fast lookup.

BEGIN;

CREATE TABLE IF NOT EXISTS spans (
  span_id TEXT PRIMARY KEY,
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  page_index INTEGER NOT NULL,
  span_index INTEGER NOT NULL,
  text TEXT NOT NULL,
  bbox JSONB,
  origin TEXT,
  confidence NUMERIC,
  page_only BOOLEAN DEFAULT FALSE,
  source_asset_id UUID REFERENCES rag_assets(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_spans_document ON spans(document_id);
CREATE INDEX IF NOT EXISTS idx_spans_document_page ON spans(document_id, page_index);
CREATE INDEX IF NOT EXISTS idx_spans_page_index ON spans(page_index);
CREATE UNIQUE INDEX IF NOT EXISTS idx_spans_doc_page_index ON spans(document_id, page_index, span_index);

COMMIT;
