-- 005_matter_schema.sql

BEGIN;

-- Clean up legacy objects
DROP FUNCTION IF EXISTS search_text_chunks(vector(1536), uuid, integer);
DROP FUNCTION IF EXISTS search_images(vector(768), uuid, integer);

DROP TABLE IF EXISTS document_images CASCADE;
DROP TABLE IF EXISTS document_chunks CASCADE;
DROP TABLE IF EXISTS documents CASCADE;

-- Organisations
CREATE TABLE organisations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Matters
CREATE TABLE matters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  matter_number TEXT NOT NULL,
  title TEXT NOT NULL,
  date_of_instruction DATE,
  expert_name TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'archived')),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX uq_matters_org_number ON matters(organisation_id, matter_number);

-- Document categories
CREATE TABLE document_categories (
  id SERIAL PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Matter documents
CREATE TABLE documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  matter_id UUID NOT NULL REFERENCES matters(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES document_categories(id),
  original_filename TEXT NOT NULL,
  title TEXT,
  status TEXT NOT NULL DEFAULT 'uploaded'
    CHECK (status IN ('uploaded', 'ragorch-processing', 'ragorch-complete', 'ragorch-failed', 'archived')),
  storage_root TEXT NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);

CREATE INDEX idx_documents_matter ON documents(matter_id);
CREATE INDEX idx_documents_status_new ON documents(status);

-- Text chunks (retained for search/embeddings)
CREATE TABLE document_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  text TEXT NOT NULL,
  text_embedding vector(1536),
  provenance JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_document_chunk UNIQUE (document_id, chunk_index)
);

CREATE INDEX idx_chunk_document ON document_chunks(document_id);
CREATE INDEX idx_chunk_embedding_new
  ON document_chunks USING ivfflat (text_embedding vector_cosine_ops)
  WITH (lists = 100);

-- Image artefacts (per page / classification)
CREATE TABLE document_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chunk_id UUID REFERENCES document_chunks(id) ON DELETE SET NULL,
  storage_path TEXT,
  image_embedding vector(768),
  classification TEXT,
  description TEXT,
  page_number INTEGER,
  bbox JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_images_document_new ON document_images(document_id);
CREATE INDEX idx_images_classification_new ON document_images(classification);
CREATE INDEX idx_images_embedding_new
  ON document_images USING ivfflat (image_embedding vector_cosine_ops)
  WITH (lists = 100);

-- RAG artefacts (general storage for rasters, markdown, json)
CREATE TABLE rag_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  page_index INTEGER,
  asset_type TEXT NOT NULL,
  storage_path TEXT,
  mime_type TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_rag_assets_document ON rag_assets(document_id);
CREATE INDEX idx_rag_assets_page ON rag_assets(document_id, page_index);
CREATE INDEX idx_rag_assets_type ON rag_assets(asset_type);

-- Task definitions (admin configurable)
CREATE TABLE task_definitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  description TEXT,
  default_model TEXT,
  prompt_template TEXT,
  settings JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Task runs per document
CREATE TABLE task_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_definition_id UUID NOT NULL REFERENCES task_definitions(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
  progress NUMERIC(5,2) NOT NULL DEFAULT 0,
  message TEXT,
  requested_by TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

CREATE INDEX idx_task_runs_document ON task_runs(document_id);
CREATE INDEX idx_task_runs_definition ON task_runs(task_definition_id);
CREATE INDEX idx_task_runs_status ON task_runs(status);

-- Task outputs (may be multiple per run)
CREATE TABLE task_run_outputs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_run_id UUID NOT NULL REFERENCES task_runs(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL,
  storage_path TEXT,
  data JSONB,
  summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_task_outputs_run ON task_run_outputs(task_run_id);

-- Optional future ACL mapping
CREATE TABLE matter_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  matter_id UUID NOT NULL REFERENCES matters(id) ON DELETE CASCADE,
  user_identifier TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'viewer',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_matter_users_matter ON matter_users(matter_id);

-- Vector search helper functions (updated to new schema)
CREATE OR REPLACE FUNCTION search_text_chunks(
  query_embedding vector(1536),
  doc_id UUID DEFAULT NULL,
  result_limit INTEGER DEFAULT 5
)
RETURNS TABLE (
  id UUID,
  document_id UUID,
  chunk_index INTEGER,
  text TEXT,
  provenance JSONB,
  similarity FLOAT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    c.id,
    c.document_id,
    c.chunk_index,
    c.text,
    c.provenance,
    1 - (c.text_embedding <=> query_embedding) AS similarity
  FROM document_chunks c
  WHERE (doc_id IS NULL OR c.document_id = doc_id)
    AND c.text_embedding IS NOT NULL
  ORDER BY c.text_embedding <=> query_embedding
  LIMIT result_limit;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION search_images(
  query_embedding vector(768),
  doc_id UUID DEFAULT NULL,
  result_limit INTEGER DEFAULT 5
)
RETURNS TABLE (
  id UUID,
  document_id UUID,
  classification TEXT,
  description TEXT,
  page_number INTEGER,
  bbox JSONB,
  storage_path TEXT,
  similarity FLOAT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    i.id,
    i.document_id,
    i.classification,
    i.description,
    i.page_number,
    i.bbox,
    i.storage_path,
    1 - (i.image_embedding <=> query_embedding) AS similarity
  FROM document_images i
  WHERE (doc_id IS NULL OR i.document_id = doc_id)
    AND i.image_embedding IS NOT NULL
  ORDER BY i.image_embedding <=> query_embedding
  LIMIT result_limit;
END;
$$ LANGUAGE plpgsql;

-- Seed rows
INSERT INTO organisations (slug, display_name)
VALUES ('melbourne-medicolegal', 'Melbourne Medicolegal')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO document_categories (code, display_name, description)
VALUES
  ('LOI', 'Letter of Instruction', 'Documents instructing an expert'),
  ('EVIDENCE', 'Evidence', 'Medical evidence and attachments')
ON CONFLICT (code) DO NOTHING;

INSERT INTO task_definitions (code, display_name, description, default_model, prompt_template)
VALUES
  ('chronology', 'Generate Chronology', 'Produce medical chronology with citations', NULL, NULL),
  ('summarise', 'Summarise Document', 'Generate high-level summary of document contents', NULL, NULL)
ON CONFLICT (code) DO NOTHING;

COMMIT;

