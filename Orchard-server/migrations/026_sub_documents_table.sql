-- Migration: Add sub_documents table for bundle segmentation
-- This table stores the sub-documents detected within PDF bundles

BEGIN;

CREATE TABLE IF NOT EXISTS sub_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    sub_doc_id VARCHAR(64) NOT NULL,
    start_page INT NOT NULL,
    end_page INT NOT NULL,
    page_count INT NOT NULL,
    
    -- Hierarchical classification
    category VARCHAR(50) NOT NULL,        -- CLINICAL_RECORDS, DIAGNOSTIC, etc.
    doc_type VARCHAR(50) NOT NULL,        -- HOSPITAL, RADIOLOGY, etc.
    subtype VARCHAR(50) NOT NULL,         -- discharge_summary, etc.
    specialty VARCHAR(50),                -- orthopaedic_surgery, etc. (nullable)
    practitioner VARCHAR(200),            -- Dr Name (nullable)
    
    -- Metadata
    inferred_title TEXT NOT NULL,
    document_date DATE,
    summary TEXT,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- Constraints
    CONSTRAINT sub_documents_page_range_valid CHECK (start_page >= 0 AND end_page >= start_page),
    CONSTRAINT sub_documents_page_count_valid CHECK (page_count = end_page - start_page + 1),
    UNIQUE(document_id, sub_doc_id)
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_sub_documents_document ON sub_documents(document_id);
CREATE INDEX IF NOT EXISTS idx_sub_documents_category ON sub_documents(category);
CREATE INDEX IF NOT EXISTS idx_sub_documents_specialty ON sub_documents(specialty) WHERE specialty IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sub_documents_doc_type ON sub_documents(doc_type);
CREATE INDEX IF NOT EXISTS idx_sub_documents_date ON sub_documents(document_date) WHERE document_date IS NOT NULL;

-- Comment on table
COMMENT ON TABLE sub_documents IS 'Sub-documents detected within PDF bundles via bundle segmentation';
COMMENT ON COLUMN sub_documents.category IS 'Top-level category: CLINICAL_RECORDS, DIAGNOSTIC, CORRESPONDENCE, LEGAL, ADMINISTRATIVE';
COMMENT ON COLUMN sub_documents.doc_type IS 'Type within category: HOSPITAL, RADIOLOGY, etc.';
COMMENT ON COLUMN sub_documents.subtype IS 'Specific document type: discharge_summary, radiologist_report, etc.';
COMMENT ON COLUMN sub_documents.specialty IS 'Medical specialty for applicable document types';
COMMENT ON COLUMN sub_documents.practitioner IS 'Doctor/practitioner name if detected';

COMMIT;
