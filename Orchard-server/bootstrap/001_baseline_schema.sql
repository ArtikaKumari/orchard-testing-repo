--
-- PostgreSQL database dump
--


-- Dumped from database version 16.11 (Debian 16.11-1.pgdg12+1)
-- Dumped by pg_dump version 16.11 (Debian 16.11-1.pgdg12+1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


--
-- Name: vector; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;


--
-- Name: EXTENSION vector; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION vector IS 'vector data type and ivfflat and hnsw access methods';


--
-- Name: create_default_report_for_matter(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_default_report_for_matter() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
  new_report_id UUID;
  template_sections JSONB;
BEGIN
  -- Get default template sections
  SELECT default_sections INTO template_sections
  FROM report_templates
  WHERE code = 'medicolegal-standard';

  -- Create report
  INSERT INTO reports (matter_id, title, template_code, status)
  VALUES (NEW.id, 'Medicolegal Report', 'medicolegal-standard', 'draft')
  RETURNING id INTO new_report_id;

  -- Create sections from template
  INSERT INTO report_sections (report_id, code, display_name, display_order)
  SELECT 
    new_report_id,
    section->>'code',
    section->>'display_name',
    (section->>'display_order')::integer
  FROM jsonb_array_elements(template_sections) AS section;

  RETURN NEW;
END;
$$;


--
-- Name: create_field_values_from_template(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_field_values_from_template() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  INSERT INTO report_field_values (report_id, field_code, value, source)
  SELECT
    NEW.id,
    tfd.field_code,
    NULL,
    'manual'
  FROM template_field_definitions tfd
  WHERE tfd.template_code = NEW.template_code
    AND tfd.field_type != 'content_section';

  RETURN NEW;
END;
$$;


--
-- Name: search_images(public.vector, uuid, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.search_images(query_embedding public.vector, doc_id uuid DEFAULT NULL::uuid, result_limit integer DEFAULT 5) RETURNS TABLE(id uuid, document_id uuid, classification text, description text, page_number integer, bbox jsonb, storage_path text, similarity double precision)
    LANGUAGE plpgsql
    AS $$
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
$$;


--
-- Name: search_text_chunks(public.vector, uuid, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.search_text_chunks(query_embedding public.vector, doc_id uuid DEFAULT NULL::uuid, result_limit integer DEFAULT 5) RETURNS TABLE(id uuid, document_id uuid, chunk_index integer, text text, provenance jsonb, similarity double precision)
    LANGUAGE plpgsql
    AS $$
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
$$;


--
-- Name: update_fact_queries_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_fact_queries_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;


--
-- Name: update_prompts_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_prompts_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: chat_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chat_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    thread_id uuid NOT NULL,
    role text NOT NULL,
    content text NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chat_messages_role_check CHECK ((role = ANY (ARRAY['user'::text, 'assistant'::text, 'system'::text])))
);


--
-- Name: chat_threads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chat_threads (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    matter_id uuid NOT NULL,
    title text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    mode text DEFAULT 'facts'::text
);


--
-- Name: document_categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.document_categories (
    id integer NOT NULL,
    code text NOT NULL,
    display_name text NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: document_categories_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.document_categories_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: document_categories_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.document_categories_id_seq OWNED BY public.document_categories.id;


--
-- Name: document_chunks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.document_chunks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    document_id uuid NOT NULL,
    chunk_index integer NOT NULL,
    text text NOT NULL,
    text_embedding public.vector(1536),
    provenance jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: document_images; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.document_images (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    document_id uuid NOT NULL,
    chunk_id uuid,
    storage_path text,
    image_embedding public.vector(768),
    classification text,
    description text,
    page_number integer,
    bbox jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: documents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.documents (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    matter_id uuid NOT NULL,
    category_id integer NOT NULL,
    original_filename text NOT NULL,
    title text,
    status text DEFAULT 'uploaded'::text NOT NULL,
    storage_root text NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    processed_at timestamp with time zone,
    CONSTRAINT documents_status_check CHECK ((status = ANY (ARRAY['uploaded'::text, 'processing'::text, 'completed'::text, 'failed'::text, 'ragorch-processing'::text, 'ragorch-complete'::text, 'ragorch-failed'::text])))
);


--
-- Name: fact_queries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fact_queries (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    section_code text NOT NULL,
    query_code text NOT NULL,
    display_order integer NOT NULL,
    question text NOT NULL,
    search_terms jsonb NOT NULL,
    prompt_template text NOT NULL,
    output_guidance text,
    active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: fact_section_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fact_section_assignments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    fact_id uuid NOT NULL,
    section_id uuid NOT NULL,
    assigned_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: facts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.facts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    message_id uuid NOT NULL,
    thread_id uuid NOT NULL,
    sentence_id text NOT NULL,
    original_text text NOT NULL,
    edited_text text,
    status text DEFAULT 'pending'::text NOT NULL,
    reviewed_at timestamp with time zone,
    citations jsonb DEFAULT '[]'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    matter_id uuid,
    retrieved_pages jsonb DEFAULT '[]'::jsonb,
    category text,
    CONSTRAINT facts_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'accepted'::text, 'removed'::text])))
);


--
-- Name: matter_users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.matter_users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    matter_id uuid NOT NULL,
    user_identifier text NOT NULL,
    role text DEFAULT 'viewer'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: matters; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.matters (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organisation_id uuid NOT NULL,
    matter_number text NOT NULL,
    title text NOT NULL,
    date_of_instruction date,
    expert_name text,
    status text DEFAULT 'open'::text NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    clickup_task_id text,
    document_storage_url text,
    integration_metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    canonical_loi_document_id uuid,
    CONSTRAINT matters_status_check CHECK ((status = ANY (ARRAY['open'::text, 'closed'::text, 'archived'::text])))
);


--
-- Name: organisations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organisations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    slug text NOT NULL,
    display_name text NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: prompts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.prompts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    service character varying(50) NOT NULL,
    name character varying(100) NOT NULL,
    description text,
    content text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: rag_assets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rag_assets (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    document_id uuid NOT NULL,
    page_index integer,
    asset_type text NOT NULL,
    storage_path text,
    mime_type text,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: rag_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rag_settings (
    id integer NOT NULL,
    char_threshold integer DEFAULT 150 NOT NULL,
    thumbnail_width integer DEFAULT 320 NOT NULL,
    ocr_raster_dpi integer DEFAULT 120 NOT NULL,
    enable_debug_logging boolean DEFAULT false NOT NULL,
    worker_threads integer DEFAULT 2 NOT NULL,
    callback_timeout integer DEFAULT 30 NOT NULL,
    request_timeout integer DEFAULT 120 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    classification_model_primary character varying(100) DEFAULT 'qwen/qwen3-vl-8b-instruct'::character varying,
    classification_model_secondary character varying(100) DEFAULT 'qwen/qwen3-vl-32b-instruct'::character varying,
    classification_model_tertiary character varying(100) DEFAULT 'google/gemini-3-flash'::character varying,
    markdown_model_primary character varying(100) DEFAULT 'qwen/qwen3-vl-8b-instruct'::character varying,
    markdown_model_secondary character varying(100) DEFAULT 'google/gemini-3-flash'::character varying,
    markdown_model_tertiary character varying(100) DEFAULT 'openai/gpt-5.1-mini'::character varying,
    description_model_primary character varying(100) DEFAULT 'google/gemini-3-flash'::character varying,
    description_model_secondary character varying(100) DEFAULT 'openai/gpt-5.2-mini'::character varying,
    description_model_tertiary character varying(100) DEFAULT 'qwen/qwen3-vl-32b-instruct'::character varying,
    ocr_model_primary character varying(100) DEFAULT 'qwen/qwen3-vl-32b-instruct'::character varying,
    ocr_model_secondary character varying(100) DEFAULT 'google/gemini-3-flash'::character varying,
    ocr_model_tertiary character varying(100) DEFAULT 'meta-llama/llama-4-maverick'::character varying,
    embedding_model_primary character varying(100) DEFAULT 'text-embedding-3-small'::character varying,
    embedding_model_secondary character varying(100) DEFAULT 'openai/text-embedding-3-small'::character varying,
    ocr_backend character varying(20) DEFAULT 'vlm'::character varying,
    similarity_threshold numeric(3,2) DEFAULT 0.60
);


--
-- Name: rag_settings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.rag_settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: rag_settings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.rag_settings_id_seq OWNED BY public.rag_settings.id;


--
-- Name: report_field_values; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.report_field_values (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    report_id uuid NOT NULL,
    field_code text NOT NULL,
    value text,
    source text DEFAULT 'manual'::text NOT NULL,
    source_metadata jsonb DEFAULT '{}'::jsonb,
    conflict_flag boolean DEFAULT false NOT NULL,
    last_modified_by text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT report_field_values_source_check CHECK ((source = ANY (ARRAY['manual'::text, 'clickup'::text, 'loi'::text, 'agent'::text])))
);


--
-- Name: report_field_versions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.report_field_versions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    report_id uuid NOT NULL,
    field_code text NOT NULL,
    value text,
    source text DEFAULT 'manual'::text NOT NULL,
    source_metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT report_field_versions_source_check CHECK ((source = ANY (ARRAY['manual'::text, 'clickup'::text, 'loi'::text, 'agent'::text])))
);


--
-- Name: report_sections; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.report_sections (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    report_id uuid NOT NULL,
    code text NOT NULL,
    display_name text NOT NULL,
    display_order integer DEFAULT 0 NOT NULL,
    prose text,
    prose_generated_at timestamp with time zone,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: report_templates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.report_templates (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    display_name text NOT NULL,
    description text,
    default_sections jsonb DEFAULT '[]'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    matter_id uuid NOT NULL,
    title text NOT NULL,
    template_code text,
    status text DEFAULT 'draft'::text NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT reports_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'in_progress'::text, 'complete'::text, 'archived'::text])))
);


--
-- Name: schema_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schema_migrations (
    filename text NOT NULL,
    applied_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: spans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.spans (
    span_id text NOT NULL,
    document_id uuid NOT NULL,
    page_index integer NOT NULL,
    span_index integer NOT NULL,
    text text NOT NULL,
    bbox jsonb,
    origin text,
    confidence numeric,
    page_only boolean DEFAULT false,
    source_asset_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: sub_documents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sub_documents (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    document_id uuid NOT NULL,
    sub_doc_id character varying(64) NOT NULL,
    start_page integer NOT NULL,
    end_page integer NOT NULL,
    page_count integer NOT NULL,
    category character varying(50) NOT NULL,
    doc_type character varying(50) NOT NULL,
    subtype character varying(50) NOT NULL,
    specialty character varying(50),
    practitioner character varying(200),
    inferred_title text NOT NULL,
    document_date date,
    summary text,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT sub_documents_page_count_valid CHECK ((page_count = ((end_page - start_page) + 1))),
    CONSTRAINT sub_documents_page_range_valid CHECK (((start_page >= 0) AND (end_page >= start_page)))
);


--
-- Name: TABLE sub_documents; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.sub_documents IS 'Sub-documents detected within PDF bundles via bundle segmentation';


--
-- Name: COLUMN sub_documents.category; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.sub_documents.category IS 'Top-level category: CLINICAL_RECORDS, DIAGNOSTIC, CORRESPONDENCE, LEGAL, ADMINISTRATIVE';


--
-- Name: COLUMN sub_documents.doc_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.sub_documents.doc_type IS 'Type within category: HOSPITAL, RADIOLOGY, etc.';


--
-- Name: COLUMN sub_documents.subtype; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.sub_documents.subtype IS 'Specific document type: discharge_summary, radiologist_report, etc.';


--
-- Name: COLUMN sub_documents.specialty; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.sub_documents.specialty IS 'Medical specialty for applicable document types';


--
-- Name: COLUMN sub_documents.practitioner; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.sub_documents.practitioner IS 'Doctor/practitioner name if detected';


--
-- Name: task_definitions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_definitions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    display_name text NOT NULL,
    description text,
    default_model text,
    prompt_template text,
    settings jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    default_user_prompt text,
    is_sheldon boolean DEFAULT false NOT NULL,
    report_section_code character varying(100)
);


--
-- Name: task_run_outputs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_run_outputs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    task_run_id uuid NOT NULL,
    content_type text NOT NULL,
    storage_path text,
    data jsonb,
    summary text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: task_runs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_runs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    task_definition_id uuid NOT NULL,
    document_id uuid,
    status text DEFAULT 'queued'::text NOT NULL,
    progress numeric(5,2) DEFAULT 0 NOT NULL,
    message text,
    requested_by text,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    started_at timestamp with time zone,
    completed_at timestamp with time zone,
    matter_id uuid NOT NULL,
    CONSTRAINT task_runs_status_check CHECK ((status = ANY (ARRAY['queued'::text, 'running'::text, 'succeeded'::text, 'failed'::text, 'cancelled'::text])))
);


--
-- Name: template_field_definitions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.template_field_definitions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    template_code text NOT NULL,
    field_code text NOT NULL,
    field_type text NOT NULL,
    display_name text NOT NULL,
    display_order integer DEFAULT 0 NOT NULL,
    group_name text,
    allowed_values jsonb,
    placeholder text,
    required boolean DEFAULT false NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT template_field_definitions_field_type_check CHECK ((field_type = ANY (ARRAY['text'::text, 'date'::text, 'select'::text, 'textarea'::text, 'question_list'::text, 'content_section'::text])))
);


--
-- Name: document_categories id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_categories ALTER COLUMN id SET DEFAULT nextval('public.document_categories_id_seq'::regclass);


--
-- Name: rag_settings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rag_settings ALTER COLUMN id SET DEFAULT nextval('public.rag_settings_id_seq'::regclass);


--
-- Name: chat_messages chat_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_messages
    ADD CONSTRAINT chat_messages_pkey PRIMARY KEY (id);


--
-- Name: chat_threads chat_threads_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_threads
    ADD CONSTRAINT chat_threads_pkey PRIMARY KEY (id);


--
-- Name: document_categories document_categories_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_categories
    ADD CONSTRAINT document_categories_code_key UNIQUE (code);


--
-- Name: document_categories document_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_categories
    ADD CONSTRAINT document_categories_pkey PRIMARY KEY (id);


--
-- Name: document_chunks document_chunks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_chunks
    ADD CONSTRAINT document_chunks_pkey PRIMARY KEY (id);


--
-- Name: document_images document_images_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_images
    ADD CONSTRAINT document_images_pkey PRIMARY KEY (id);


--
-- Name: documents documents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.documents
    ADD CONSTRAINT documents_pkey PRIMARY KEY (id);


--
-- Name: fact_queries fact_queries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fact_queries
    ADD CONSTRAINT fact_queries_pkey PRIMARY KEY (id);


--
-- Name: fact_queries fact_queries_section_code_query_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fact_queries
    ADD CONSTRAINT fact_queries_section_code_query_code_key UNIQUE (section_code, query_code);


--
-- Name: fact_section_assignments fact_section_assignments_fact_id_section_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fact_section_assignments
    ADD CONSTRAINT fact_section_assignments_fact_id_section_id_key UNIQUE (fact_id, section_id);


--
-- Name: fact_section_assignments fact_section_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fact_section_assignments
    ADD CONSTRAINT fact_section_assignments_pkey PRIMARY KEY (id);


--
-- Name: facts facts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.facts
    ADD CONSTRAINT facts_pkey PRIMARY KEY (id);


--
-- Name: matter_users matter_users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.matter_users
    ADD CONSTRAINT matter_users_pkey PRIMARY KEY (id);


--
-- Name: matters matters_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.matters
    ADD CONSTRAINT matters_pkey PRIMARY KEY (id);


--
-- Name: organisations organisations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organisations
    ADD CONSTRAINT organisations_pkey PRIMARY KEY (id);


--
-- Name: organisations organisations_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organisations
    ADD CONSTRAINT organisations_slug_key UNIQUE (slug);


--
-- Name: prompts prompts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prompts
    ADD CONSTRAINT prompts_pkey PRIMARY KEY (id);


--
-- Name: prompts prompts_service_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prompts
    ADD CONSTRAINT prompts_service_name_key UNIQUE (service, name);


--
-- Name: rag_assets rag_assets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rag_assets
    ADD CONSTRAINT rag_assets_pkey PRIMARY KEY (id);


--
-- Name: rag_settings rag_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rag_settings
    ADD CONSTRAINT rag_settings_pkey PRIMARY KEY (id);


--
-- Name: report_field_values report_field_values_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_field_values
    ADD CONSTRAINT report_field_values_pkey PRIMARY KEY (id);


--
-- Name: report_field_values report_field_values_report_id_field_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_field_values
    ADD CONSTRAINT report_field_values_report_id_field_code_key UNIQUE (report_id, field_code);


--
-- Name: report_field_versions report_field_versions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_field_versions
    ADD CONSTRAINT report_field_versions_pkey PRIMARY KEY (id);


--
-- Name: report_sections report_sections_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_sections
    ADD CONSTRAINT report_sections_pkey PRIMARY KEY (id);


--
-- Name: report_templates report_templates_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_templates
    ADD CONSTRAINT report_templates_code_key UNIQUE (code);


--
-- Name: report_templates report_templates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_templates
    ADD CONSTRAINT report_templates_pkey PRIMARY KEY (id);


--
-- Name: reports reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_pkey PRIMARY KEY (id);


--
-- Name: schema_migrations schema_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schema_migrations
    ADD CONSTRAINT schema_migrations_pkey PRIMARY KEY (filename);


--
-- Name: spans spans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.spans
    ADD CONSTRAINT spans_pkey PRIMARY KEY (span_id);


--
-- Name: sub_documents sub_documents_document_id_sub_doc_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sub_documents
    ADD CONSTRAINT sub_documents_document_id_sub_doc_id_key UNIQUE (document_id, sub_doc_id);


--
-- Name: sub_documents sub_documents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sub_documents
    ADD CONSTRAINT sub_documents_pkey PRIMARY KEY (id);


--
-- Name: task_definitions task_definitions_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_definitions
    ADD CONSTRAINT task_definitions_code_key UNIQUE (code);


--
-- Name: task_definitions task_definitions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_definitions
    ADD CONSTRAINT task_definitions_pkey PRIMARY KEY (id);


--
-- Name: task_run_outputs task_run_outputs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_run_outputs
    ADD CONSTRAINT task_run_outputs_pkey PRIMARY KEY (id);


--
-- Name: task_runs task_runs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_runs
    ADD CONSTRAINT task_runs_pkey PRIMARY KEY (id);


--
-- Name: template_field_definitions template_field_definitions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.template_field_definitions
    ADD CONSTRAINT template_field_definitions_pkey PRIMARY KEY (id);


--
-- Name: template_field_definitions template_field_definitions_template_code_field_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.template_field_definitions
    ADD CONSTRAINT template_field_definitions_template_code_field_code_key UNIQUE (template_code, field_code);


--
-- Name: document_chunks uq_document_chunk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_chunks
    ADD CONSTRAINT uq_document_chunk UNIQUE (document_id, chunk_index);


--
-- Name: idx_chat_messages_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_chat_messages_created_at ON public.chat_messages USING btree (created_at);


--
-- Name: idx_chat_messages_thread; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_chat_messages_thread ON public.chat_messages USING btree (thread_id);


--
-- Name: idx_chat_threads_matter; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_chat_threads_matter ON public.chat_threads USING btree (matter_id);


--
-- Name: idx_chat_threads_mode; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_chat_threads_mode ON public.chat_threads USING btree (mode);


--
-- Name: idx_chunk_document; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_chunk_document ON public.document_chunks USING btree (document_id);


--
-- Name: idx_chunk_embedding_new; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_chunk_embedding_new ON public.document_chunks USING ivfflat (text_embedding public.vector_cosine_ops) WITH (lists='100');


--
-- Name: idx_chunks_document_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_chunks_document_id ON public.document_chunks USING btree (document_id);


--
-- Name: idx_chunks_embedding; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_chunks_embedding ON public.document_chunks USING ivfflat (text_embedding public.vector_cosine_ops) WITH (lists='100');


--
-- Name: idx_documents_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_documents_created_at ON public.documents USING btree (created_at DESC);


--
-- Name: idx_documents_matter; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_documents_matter ON public.documents USING btree (matter_id);


--
-- Name: idx_documents_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_documents_status ON public.documents USING btree (status);


--
-- Name: idx_documents_status_new; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_documents_status_new ON public.documents USING btree (status);


--
-- Name: idx_fact_queries_section; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fact_queries_section ON public.fact_queries USING btree (section_code, display_order);


--
-- Name: idx_fact_section_fact; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fact_section_fact ON public.fact_section_assignments USING btree (fact_id);


--
-- Name: idx_fact_section_section; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fact_section_section ON public.fact_section_assignments USING btree (section_id);


--
-- Name: idx_facts_category; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_facts_category ON public.facts USING btree (category) WHERE (category IS NOT NULL);


--
-- Name: idx_facts_matter; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_facts_matter ON public.facts USING btree (matter_id);


--
-- Name: idx_facts_message; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_facts_message ON public.facts USING btree (message_id);


--
-- Name: idx_facts_retrieved_pages; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_facts_retrieved_pages ON public.facts USING gin (retrieved_pages);


--
-- Name: idx_facts_sentence; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_facts_sentence ON public.facts USING btree (sentence_id);


--
-- Name: idx_facts_thread; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_facts_thread ON public.facts USING btree (thread_id);


--
-- Name: idx_field_versions_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_field_versions_created ON public.report_field_versions USING btree (report_id, field_code, created_at DESC);


--
-- Name: idx_field_versions_report_field; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_field_versions_report_field ON public.report_field_versions USING btree (report_id, field_code);


--
-- Name: idx_images_classification; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_images_classification ON public.document_images USING btree (classification);


--
-- Name: idx_images_classification_new; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_images_classification_new ON public.document_images USING btree (classification);


--
-- Name: idx_images_document_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_images_document_id ON public.document_images USING btree (document_id);


--
-- Name: idx_images_document_new; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_images_document_new ON public.document_images USING btree (document_id);


--
-- Name: idx_images_embedding; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_images_embedding ON public.document_images USING ivfflat (image_embedding public.vector_cosine_ops) WITH (lists='100');


--
-- Name: idx_images_embedding_new; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_images_embedding_new ON public.document_images USING ivfflat (image_embedding public.vector_cosine_ops) WITH (lists='100');


--
-- Name: idx_matter_users_matter; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_matter_users_matter ON public.matter_users USING btree (matter_id);


--
-- Name: idx_matters_canonical_loi; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_matters_canonical_loi ON public.matters USING btree (canonical_loi_document_id) WHERE (canonical_loi_document_id IS NOT NULL);


--
-- Name: idx_prompts_service; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_prompts_service ON public.prompts USING btree (service);


--
-- Name: idx_rag_assets_document; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_rag_assets_document ON public.rag_assets USING btree (document_id);


--
-- Name: idx_rag_assets_page; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_rag_assets_page ON public.rag_assets USING btree (document_id, page_index);


--
-- Name: idx_rag_assets_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_rag_assets_type ON public.rag_assets USING btree (asset_type);


--
-- Name: idx_report_sections_code; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_report_sections_code ON public.report_sections USING btree (report_id, code);


--
-- Name: idx_report_sections_report; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_report_sections_report ON public.report_sections USING btree (report_id);


--
-- Name: idx_reports_matter; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_reports_matter ON public.reports USING btree (matter_id);


--
-- Name: idx_reports_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_reports_status ON public.reports USING btree (status);


--
-- Name: idx_rfv_conflicts; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_rfv_conflicts ON public.report_field_values USING btree (report_id) WHERE (conflict_flag = true);


--
-- Name: idx_rfv_report; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_rfv_report ON public.report_field_values USING btree (report_id);


--
-- Name: idx_spans_doc_page_index; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_spans_doc_page_index ON public.spans USING btree (document_id, page_index, span_index);


--
-- Name: idx_spans_document; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_spans_document ON public.spans USING btree (document_id);


--
-- Name: idx_spans_document_page; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_spans_document_page ON public.spans USING btree (document_id, page_index);


--
-- Name: idx_spans_page_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_spans_page_index ON public.spans USING btree (page_index);


--
-- Name: idx_sub_documents_category; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sub_documents_category ON public.sub_documents USING btree (category);


--
-- Name: idx_sub_documents_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sub_documents_date ON public.sub_documents USING btree (document_date) WHERE (document_date IS NOT NULL);


--
-- Name: idx_sub_documents_doc_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sub_documents_doc_type ON public.sub_documents USING btree (doc_type);


--
-- Name: idx_sub_documents_document; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sub_documents_document ON public.sub_documents USING btree (document_id);


--
-- Name: idx_sub_documents_specialty; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sub_documents_specialty ON public.sub_documents USING btree (specialty) WHERE (specialty IS NOT NULL);


--
-- Name: idx_task_definitions_is_sheldon; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_definitions_is_sheldon ON public.task_definitions USING btree (is_sheldon);


--
-- Name: idx_task_outputs_run; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_outputs_run ON public.task_run_outputs USING btree (task_run_id);


--
-- Name: idx_task_runs_definition; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_runs_definition ON public.task_runs USING btree (task_definition_id);


--
-- Name: idx_task_runs_document; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_runs_document ON public.task_runs USING btree (document_id);


--
-- Name: idx_task_runs_matter; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_runs_matter ON public.task_runs USING btree (matter_id);


--
-- Name: idx_task_runs_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_runs_status ON public.task_runs USING btree (status);


--
-- Name: idx_tfd_group; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tfd_group ON public.template_field_definitions USING btree (template_code, group_name);


--
-- Name: idx_tfd_template; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tfd_template ON public.template_field_definitions USING btree (template_code);


--
-- Name: uq_matters_clickup_task_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_matters_clickup_task_id ON public.matters USING btree (clickup_task_id) WHERE (clickup_task_id IS NOT NULL);


--
-- Name: uq_matters_org_number; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_matters_org_number ON public.matters USING btree (organisation_id, matter_number);


--
-- Name: fact_queries fact_queries_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER fact_queries_updated_at BEFORE UPDATE ON public.fact_queries FOR EACH ROW EXECUTE FUNCTION public.update_fact_queries_updated_at();


--
-- Name: prompts prompts_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER prompts_updated_at BEFORE UPDATE ON public.prompts FOR EACH ROW EXECUTE FUNCTION public.update_prompts_updated_at();


--
-- Name: matters trigger_create_default_report; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_create_default_report AFTER INSERT ON public.matters FOR EACH ROW EXECUTE FUNCTION public.create_default_report_for_matter();


--
-- Name: reports trigger_create_field_values; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_create_field_values AFTER INSERT ON public.reports FOR EACH ROW EXECUTE FUNCTION public.create_field_values_from_template();


--
-- Name: chat_messages chat_messages_thread_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_messages
    ADD CONSTRAINT chat_messages_thread_id_fkey FOREIGN KEY (thread_id) REFERENCES public.chat_threads(id) ON DELETE CASCADE;


--
-- Name: chat_threads chat_threads_matter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_threads
    ADD CONSTRAINT chat_threads_matter_id_fkey FOREIGN KEY (matter_id) REFERENCES public.matters(id) ON DELETE CASCADE;


--
-- Name: document_chunks document_chunks_document_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_chunks
    ADD CONSTRAINT document_chunks_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE;


--
-- Name: document_images document_images_chunk_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_images
    ADD CONSTRAINT document_images_chunk_id_fkey FOREIGN KEY (chunk_id) REFERENCES public.document_chunks(id) ON DELETE SET NULL;


--
-- Name: document_images document_images_document_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_images
    ADD CONSTRAINT document_images_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE;


--
-- Name: documents documents_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.documents
    ADD CONSTRAINT documents_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.document_categories(id);


--
-- Name: documents documents_matter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.documents
    ADD CONSTRAINT documents_matter_id_fkey FOREIGN KEY (matter_id) REFERENCES public.matters(id) ON DELETE CASCADE;


--
-- Name: fact_section_assignments fact_section_assignments_fact_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fact_section_assignments
    ADD CONSTRAINT fact_section_assignments_fact_id_fkey FOREIGN KEY (fact_id) REFERENCES public.facts(id) ON DELETE CASCADE;


--
-- Name: fact_section_assignments fact_section_assignments_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fact_section_assignments
    ADD CONSTRAINT fact_section_assignments_section_id_fkey FOREIGN KEY (section_id) REFERENCES public.report_sections(id) ON DELETE CASCADE;


--
-- Name: facts facts_matter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.facts
    ADD CONSTRAINT facts_matter_id_fkey FOREIGN KEY (matter_id) REFERENCES public.matters(id) ON DELETE CASCADE;


--
-- Name: facts facts_message_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.facts
    ADD CONSTRAINT facts_message_id_fkey FOREIGN KEY (message_id) REFERENCES public.chat_messages(id) ON DELETE CASCADE;


--
-- Name: facts facts_thread_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.facts
    ADD CONSTRAINT facts_thread_id_fkey FOREIGN KEY (thread_id) REFERENCES public.chat_threads(id) ON DELETE CASCADE;


--
-- Name: matter_users matter_users_matter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.matter_users
    ADD CONSTRAINT matter_users_matter_id_fkey FOREIGN KEY (matter_id) REFERENCES public.matters(id) ON DELETE CASCADE;


--
-- Name: matters matters_canonical_loi_document_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.matters
    ADD CONSTRAINT matters_canonical_loi_document_id_fkey FOREIGN KEY (canonical_loi_document_id) REFERENCES public.documents(id) ON DELETE SET NULL;


--
-- Name: matters matters_organisation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.matters
    ADD CONSTRAINT matters_organisation_id_fkey FOREIGN KEY (organisation_id) REFERENCES public.organisations(id) ON DELETE CASCADE;


--
-- Name: rag_assets rag_assets_document_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rag_assets
    ADD CONSTRAINT rag_assets_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE;


--
-- Name: report_field_values report_field_values_report_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_field_values
    ADD CONSTRAINT report_field_values_report_id_fkey FOREIGN KEY (report_id) REFERENCES public.reports(id) ON DELETE CASCADE;


--
-- Name: report_field_versions report_field_versions_report_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_field_versions
    ADD CONSTRAINT report_field_versions_report_id_fkey FOREIGN KEY (report_id) REFERENCES public.reports(id) ON DELETE CASCADE;


--
-- Name: report_sections report_sections_report_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_sections
    ADD CONSTRAINT report_sections_report_id_fkey FOREIGN KEY (report_id) REFERENCES public.reports(id) ON DELETE CASCADE;


--
-- Name: reports reports_matter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_matter_id_fkey FOREIGN KEY (matter_id) REFERENCES public.matters(id) ON DELETE CASCADE;


--
-- Name: spans spans_document_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.spans
    ADD CONSTRAINT spans_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE;


--
-- Name: spans spans_source_asset_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.spans
    ADD CONSTRAINT spans_source_asset_id_fkey FOREIGN KEY (source_asset_id) REFERENCES public.rag_assets(id) ON DELETE SET NULL;


--
-- Name: sub_documents sub_documents_document_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sub_documents
    ADD CONSTRAINT sub_documents_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE;


--
-- Name: task_run_outputs task_run_outputs_task_run_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_run_outputs
    ADD CONSTRAINT task_run_outputs_task_run_id_fkey FOREIGN KEY (task_run_id) REFERENCES public.task_runs(id) ON DELETE CASCADE;


--
-- Name: task_runs task_runs_document_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_runs
    ADD CONSTRAINT task_runs_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE;


--
-- Name: task_runs task_runs_matter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_runs
    ADD CONSTRAINT task_runs_matter_id_fkey FOREIGN KEY (matter_id) REFERENCES public.matters(id) ON DELETE CASCADE;


--
-- Name: task_runs task_runs_task_definition_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_runs
    ADD CONSTRAINT task_runs_task_definition_id_fkey FOREIGN KEY (task_definition_id) REFERENCES public.task_definitions(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--


