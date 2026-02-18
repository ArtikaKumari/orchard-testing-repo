-- 001_medintel_schema.sql

-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Core document table
CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filename TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  status TEXT DEFAULT 'uploaded' CHECK (status IN ('uploaded', 'processing', 'completed', 'failed')),
  metadata JSONB
);

-- Document chunks with text embeddings
CREATE TABLE IF NOT EXISTS document_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  text TEXT NOT NULL,
  text_embedding vector(1536), -- Dimension for text-embedding-3-large
  provenance JSONB, -- {pages: [1,2], bboxes: [...], section: "..."}
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_document_chunk UNIQUE (document_id, chunk_index)
);

-- Images with vision embeddings
CREATE TABLE IF NOT EXISTS document_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chunk_id UUID REFERENCES document_chunks(id) ON DELETE SET NULL,
  storage_path TEXT, -- Path to image file or base64 data
  image_embedding vector(768), -- Dimension for CLIP embeddings
  classification TEXT, -- 'printed_text', 'handwriting', 'chart', 'diagram', 'photo', 'signature'
  description TEXT, -- VLM-generated description
  page_number INTEGER,
  bbox JSONB, -- {left, top, right, bottom} or {x, y, width, height}
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for efficient querying
CREATE INDEX IF NOT EXISTS idx_documents_status ON documents(status);
CREATE INDEX IF NOT EXISTS idx_documents_created_at ON documents(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chunks_document_id ON document_chunks(document_id);
CREATE INDEX IF NOT EXISTS idx_images_document_id ON document_images(document_id);
CREATE INDEX IF NOT EXISTS idx_images_classification ON document_images(classification);

-- Create pgvector indexes for similarity search
-- Using ivfflat for now; can switch to hnsw for better performance
CREATE INDEX IF NOT EXISTS idx_chunks_embedding 
  ON document_chunks USING ivfflat (text_embedding vector_cosine_ops)
  WITH (lists = 100);

CREATE INDEX IF NOT EXISTS idx_images_embedding 
  ON document_images USING ivfflat (image_embedding vector_cosine_ops)
  WITH (lists = 100);

-- Helper function to search text chunks by similarity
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

-- Helper function to search images by similarity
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
