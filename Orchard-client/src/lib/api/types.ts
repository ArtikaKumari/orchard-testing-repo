/**
 * API surface for Orchard backend and Orchard Agent.
 *
 * This file intentionally preserves the existing import path (`@/lib/api`) and
 * re-exports domain APIs implemented in `src/lib/api/*`.
 */

// Types
export interface Organisation {
  id: string
  slug: string
  displayName: string
  createdAt?: string
  matterCount?: number
}

export interface CreateOrganisationPayload {
  slug: string
  displayName: string
}

export interface Matter {
  id: string
  matterNumber: string
  title: string
  status: 'open' | 'closed' | 'archived'
  dateOfInstruction?: string
  expertName?: string
  canonicalLoiDocumentId?: string | null
  documentStorageUrl?: string | null
  metadata?: Record<string, any>
  createdAt?: string
  updatedAt?: string
}

export interface CreateMatterPayload {
  matterNumber: string
  title: string
  dateOfInstruction?: string
  expertName?: string
  status?: 'open' | 'closed' | 'archived'
}

export interface DocumentMetadata {
  ragorch?: {
    stage?: string
    progress?: number
    message?: string
    jobId?: string
  }
  [key: string]: any
}

export interface Document {
  id: string
  title: string
  originalFilename: string
  status: string
  categoryCode: string
  categoryName?: string
  createdAt?: string
  updatedAt?: string
  processedAt?: string
  metadata?: DocumentMetadata
}

export interface SubDocument {
  id: string
  subDocId: string
  startPage: number
  endPage: number
  pageCount: number
  category: string
  docType: string
  subtype: string
  specialty?: string
  practitioner?: string
  inferredTitle: string
  documentDate?: string
  summary?: string
  createdAt?: string
}

export interface DocumentCategory {
  id: string
  code: string
  displayName: string
  description?: string
}

export interface UploadDocumentsPayload {
  files: File[]
  categoryCode: string
  title?: string
}

export interface TextChunk {
  id: string
  document_id: string
  chunk_index: number
  text: string
  provenance: {
    pages?: number[]
    spans?: string[]
  }
  filename: string
  document_title: string
  similarity: number | null
}

export interface SearchResult {
  query: string
  textChunks: TextChunk[]
  images: any[]
}

export interface RetrievedResource {
  document_id: string
  document_title?: string
  page: number
  span_id?: string
  text_preview?: string
  page_image?: string
  spans?: Array<{
    span_id?: string
    spanId?: string
    text?: string
  }>
}

export interface CitationReference {
  document_id: string
  page: number
  span_ids: string[]
}

export interface SimpleCitation {
  sentence_index: number
  sentence_text: string
  refs?: CitationReference[]
  not_found?: boolean
  searched_for?: string
}

export interface SheldonParagraph {
  index: number
  text: string
  spanIds: string[]
}

export interface CitedBlockCitation {
  citedText: string
  documentId: string
  documentTitle?: string
  page: number
  spanIds: string[]
}

export interface CitedBlock {
  text: string
  citations?: CitedBlockCitation[]
}

export interface DocumentSpan {
  spanId: string
  page: number
  text: string
  bbox?: {
    x: number
    y: number
    width: number
    height: number
  }
  pageOnly?: boolean
}

export interface SpansResponse {
  page: number
  spans: DocumentSpan[]
}

export interface SpanLookupResult {
  spanId: string
  documentId: string
  pageIndex: number
  page: number
  text: string
  bbox?: {
    x: number
    y: number
    width: number
    height: number
  }
  origin?: string
  confidence?: number | null
  pageOnly?: boolean
}

export interface RagAsset {
  id: string
  pageIndex: number | null
  assetType: string
  storagePath: string
  mimeType?: string | null
  metadata?: Record<string, any>
  createdAt?: string
}

export interface AgentStatusEvent {
  event: 'status'
  status: string
  message?: string
}

export interface AgentToolCallEvent {
  event: 'tool_call'
  tool_name: string
  tool_input: Record<string, unknown>
  call_id: string
}

export interface AgentToolResultEvent {
  event: 'tool_result'
  call_id: string
  result_preview?: string
}

export interface AgentTokenEvent {
  event: 'token'
  token: string
}

export interface AgentErrorEvent {
  event: 'error'
  error: string
  recoverable: boolean
}

export interface AgentCitation {
  document_id: string
  document_title?: string
  page_number: number
  span_id?: string
  text_snippet?: string
}

export interface AgentDoneEvent {
  event: 'done'
  citations?: AgentCitation[]
  sheldon_paragraphs?: SheldonParagraph[]
  prose?: string
  sentences?: VerifiedSentence[]
  summary?: VerificationSummary
}

export interface AgentProseCompleteEvent {
  event: 'prose_complete'
  prose: string
  retrieved_resources?: RetrievedResource[]
}

export interface AgentSheldonCompleteEvent {
  event: 'sheldon_complete'
  cited_blocks: CitedBlock[]
  full_text: string
  retrieved_resources?: RetrievedResource[]
}

export interface AgentSearchResultsEvent {
  event: 'search_results'
  total_pages: number
  documents: Array<{
    title: string
    documentId: string
    pages: number[]
  }>
}

export interface AgentVerificationStartedEvent {
  event: 'verification_started'
  total_sentences: number
}

export interface VerifiedClaim {
  id: string
  text: string
  classification: string | null
  status: string
  flagged: boolean
  citations: {
    document_id: string
    document_title: string | null
    page: number
    span_id: string | null
    cited_text: string | null
    support_strength: string
    concerns: string[]
  }[]
  contradictions: {
    document_id: string
    document_title: string | null
    page: number
    span_id: string | null
    type: string
    explanation: string
  }[]
  reasoning_notes: string | null
}

export interface VerifiedSentence {
  id: string
  text: string
  start: number
  end: number
  status: string
  claims: VerifiedClaim[]
}

export interface AgentSentenceVerifiedEvent {
  event: 'sentence_verified'
  sentence: VerifiedSentence
}

export interface VerificationSummary {
  total_claims: number
  verified_strong: number
  verified_moderate: number
  flagged: number
  no_citation: number
  contradictions: number
}

export interface AgentVerificationCompleteEvent {
  event: 'verification_complete'
  summary: VerificationSummary
}

export interface RetrievedPage {
  document_id: string
  page: number
  document_title?: string
}

export interface AgentFactExtractionCompleteEvent {
  event: 'fact_extraction_complete'
  query_code: string
  facts: ExtractedFact[]
  not_found: string | null
  retrieved_pages?: RetrievedPage[]
}

export interface AgentStageProgressEvent {
  event: 'stage_progress'
  stage: string
  processed: number
  total: number
  details: Record<string, number>
}

export interface AgentStageCompleteEvent {
  event: 'stage_complete'
  stage: string
  claims_count?: number
  sentences_count?: number
  basic_facts?: number
  clinical_facts?: number
  inferential?: number
  unclassified?: number
  citations_found?: number
  citations_not_found?: number
  strong?: number
  moderate?: number
  weak?: number
  citations_with_concerns?: number
  contradictions_found?: number
  reasoning_notes_count?: number
}

export interface ChatThread {
  id: string
  matterId: string
  title: string
  mode?: 'facts' | 'sheldon'
  createdAt?: string
  updatedAt?: string
}

export interface FactQuerySearchTerms {
  semantic: string[]
  keyword: string[]
}

export interface FactQuery {
  id: string
  sectionCode: string
  queryCode: string
  displayOrder: number
  question: string
  searchTerms: FactQuerySearchTerms
  promptTemplate: string
  outputGuidance?: string
  active: boolean
  createdAt?: string
  updatedAt?: string
}

export interface ExtractedFact {
  statement: string
  confidence: 'high' | 'medium' | 'low'
  retrieved_pages?: RetrievedPage[]
  query_code?: string
}

export interface FactExtractionResult {
  facts: ExtractedFact[]
  not_found: string | null
  retrieved_pages?: RetrievedPage[]
}

export interface SectionInfo {
  sectionCode: string
  queryCount: number
}

export interface ChatMessageRecord {
  id: string
  threadId: string
  role: 'user' | 'assistant' | 'system'
  content: string
  metadata?: Record<string, unknown>
  createdAt?: string
}

export type AgentEvent =
  | AgentStatusEvent
  | AgentToolCallEvent
  | AgentToolResultEvent
  | AgentTokenEvent
  | AgentErrorEvent
  | AgentDoneEvent
  | AgentProseCompleteEvent
  | AgentSheldonCompleteEvent
  | AgentSearchResultsEvent
  | AgentVerificationStartedEvent
  | AgentSentenceVerifiedEvent
  | AgentVerificationCompleteEvent
  | AgentFactExtractionCompleteEvent
  | AgentStageProgressEvent
  | AgentStageCompleteEvent

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
}

export interface PageRange {
  documentId: string
  startPage: number
  endPage: number
}

export interface AgentChatRequest {
  messages: ChatMessage[]
  matter_id: string
  model?: string
  task_prompt?: string
  mode?: 'simple' | 'verified' | 'sheldon' | 'facts'
  document_ids?: string[]
  page_ranges?: PageRange[]
  thread_id?: string
  message_id?: string
  task_settings?: {
    searchQueries?: string[]
    maxPages?: number
  }
  use_reasoning?: boolean
}

export interface TaskDefinition {
  id: string
  code: string
  displayName: string
  description?: string
  defaultModel?: string
  promptTemplate: string
  defaultUserPrompt: string
  isSheldon?: boolean
  reportSectionCode?: string
  settings?: Record<string, unknown>
  createdAt?: string
  updatedAt?: string
}

export interface UpdateTaskDefinitionPayload {
  displayName?: string
  description?: string
  defaultModel?: string
  promptTemplate?: string
  defaultUserPrompt?: string
  isSheldon?: boolean
  settings?: Record<string, unknown>
}

export interface CreateTaskDefinitionPayload {
  code: string
  displayName: string
  description?: string
  defaultModel?: string
  promptTemplate: string
  defaultUserPrompt: string
  isSheldon?: boolean
  settings?: Record<string, unknown>
}

export interface FactQueryExtractionRequest {
  fact_query_id: string
  matter_id: string
  model?: string
}

export type FactExtractionEvent =
  | AgentStatusEvent
  | AgentTokenEvent
  | AgentErrorEvent
  | AgentFactExtractionCompleteEvent

export interface Prompt {
  id: string
  service: string
  name: string
  description: string | null
  content: string
  createdAt: string
  updatedAt: string
}

export interface Fact {
  id: string
  messageId: string
  threadId: string
  matterId: string | null
  sentenceId: string
  category: string | null
  originalText: string
  editedText: string | null
  status: 'pending' | 'accepted' | 'removed'
  reviewedAt: string | null
  citations: {
    document_id: string
    document_title?: string
    page: number
    span_id?: string
  }[]
  retrievedPages?: RetrievedPage[]
  sectionAssignments?: {
    sectionId: string
    assignedAt: string
  }[]
  createdAt: string
}

export interface ReportTemplate {
  id: string
  code: string
  displayName: string
  description: string | null
  defaultSections: {
    code: string
    display_name: string
    display_order: number
  }[]
  createdAt: string
}

export interface Report {
  id: string
  matterId: string
  title: string
  templateCode: string | null
  status: 'draft' | 'in_progress' | 'complete' | 'archived'
  metadata: Record<string, any>
  createdAt: string
  updatedAt: string
  sectionCount?: number
  sections?: ReportSection[]
}

export interface ReportSection {
  id: string
  reportId: string
  code: string
  displayName: string
  displayOrder: number
  prose: string | null
  proseGeneratedAt: string | null
  metadata: Record<string, any>
  createdAt: string
  factCount?: number
  facts?: Fact[]
}

// =============================================================================
// Template Fields & Report Field Values
// =============================================================================

export interface TemplateFieldDefinition {
  id: string
  templateCode: string
  fieldCode: string
  fieldType: 'text' | 'date' | 'select' | 'textarea' | 'question_list' | 'content_section'
  displayName: string
  displayOrder: number
  groupName: string | null
  allowedValues: string[] | null
  placeholder: string | null
  required: boolean
  metadata: Record<string, any>
  createdAt: string
}

export interface ReportFieldValue {
  id: string
  reportId: string
  fieldCode: string
  value: string | null
  source: 'manual' | 'clickup' | 'loi' | 'agent'
  sourceMetadata: Record<string, any>
  conflictFlag: boolean
  lastModifiedBy: string | null
  createdAt: string
  updatedAt: string
  // Joined from template_field_definitions
  fieldType?: TemplateFieldDefinition['fieldType']
  displayName?: string
  displayOrder?: number
  groupName?: string | null
  allowedValues?: string[] | null
  placeholder?: string | null
  required?: boolean
}

export interface FieldConflictResolution {
  fieldCode: string
  chosenValue: string
  chosenSource: string
}

export interface FieldVersion {
  id: string
  reportId: string
  fieldCode: string
  value: string | null
  source: 'manual' | 'clickup' | 'loi' | 'agent'
  sourceMetadata: Record<string, any>
  createdAt: string
}

export interface RAGorchSettings {
  charThreshold: number
  similarityThreshold: number
  ocrBackend: 'paddle' | 'vlm'
  classificationModelPrimary: string
  classificationModelSecondary: string
  classificationModelTertiary: string
  markdownModelPrimary: string
  markdownModelSecondary: string
  markdownModelTertiary: string
  descriptionModelPrimary: string
  descriptionModelSecondary: string
  descriptionModelTertiary: string
  ocrModelPrimary: string
  ocrModelSecondary: string
  ocrModelTertiary: string
  embeddingModelPrimary: string
  embeddingModelSecondary: string
  updatedAt: string
}

export interface RAGorchConfig {
  settings: RAGorchSettings
  prompts: Prompt[]
}

