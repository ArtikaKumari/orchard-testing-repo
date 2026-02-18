'use client'

import { User, Leaf, Loader, RotateCcw, ChevronDown, ChevronRight, BookOpen } from '@/components/ui/Icons'
import { CitationChip } from './CitationChip'
import { useMemo, memo, useState, useEffect } from 'react'
import { SimpleCitation, SheldonParagraph, CitedBlock, Fact, spansAPI } from '@/lib/api'
import { CitationStep } from '@/lib/useAgentChat'
import { renderFormattedText } from './renderFormattedText'

// Unified message type for chat display
export interface DisplayMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  // Optional tool calls (for agent chat)
  toolCalls?: {
    name: string
    input: Record<string, unknown>
    status: 'running' | 'complete'
    preview?: string
    startTime?: number
    endTime?: number
  }[]
  // Optional citations (for agent chat)
  citations?: {
    document_id: string
    document_title?: string
    page_number: number
    span_id?: string
  }[]
  // Simple citations
  simpleCitations?: SimpleCitation[]
  // Sheldon Mode structured paragraphs with span IDs (legacy)
  sheldonParagraphs?: SheldonParagraph[]
  // Sheldon Mode native inline citations
  citedBlocks?: CitedBlock[]
  // Retrieved resources (for manual citation retrieval)
  retrievedResources?: {
    document_id: string
    page: number
    span_id?: string
    spans?: Array<{ span_id?: string; spanId?: string; text?: string }>
  }[]
  // Citation retrieval progress
  citationSteps?: CitationStep[]
  citationStatus?: 'idle' | 'running' | 'complete' | 'error'
  // Facts associated with this message (for task responses)
  facts?: Fact[]
  // Search results summary (from search_results SSE event)
  searchResults?: {
    total_pages: number
    documents: Array<{ title: string; documentId: string; pages: number[] }>
  }
  // Task metadata for Send to Report
  reportSectionCode?: string
  taskDisplayName?: string
}

interface MessageProps {
  message: DisplayMessage
  mode?: 'facts' | 'sheldon'
  matterId?: string
  // Callbacks
  onRetry?: (messageId: string) => void
  onRerunCitations?: (messageId: string) => void
}

// Regex to find [[cite:doc-id:page:spans]] style citations
// Supports: [[cite:doc:1]], [[cite:doc:1:spanId]], [[cite:doc:1:spanStart..spanEnd]]
const CITATION_REGEX = /\[\[cite:([^:]+):(\d+)(?::([^\]]+))?\]\]/g

interface ParsedContent {
  type: 'text' | 'citation'
  content: string
  documentId?: string
  page?: number
  spanIds?: string[] // Array of span IDs (single or range)
}

interface JsonRenderResult {
  parsed: Record<string, unknown> | unknown[] | null
  prose: string | null
}

// Helper functions for Sheldon citation parsing removed - now using structured data

/**
 * Parse span reference which can be:
 * - Single: "spanId"
 * - Range: "spanStart..spanEnd"
 */
function parseSpanRef(spanRef: string | undefined): string[] {
  if (!spanRef) return []
  
  // Check for range notation (spanStart..spanEnd)
  if (spanRef.includes('..')) {
    const [start, end] = spanRef.split('..')
    if (start && end) {
      // Return as array with start and end - the viewer will interpolate
      return [start.trim(), end.trim()]
    }
  }
  
  // Single span
  return [spanRef.trim()]
}

/**
 * Parse message content to extract inline citations
 */
function parseContent(content: string): ParsedContent[] {
  const parts: ParsedContent[] = []
  let lastIndex = 0
  let match

  CITATION_REGEX.lastIndex = 0

  while ((match = CITATION_REGEX.exec(content)) !== null) {
    // Add text before citation
    if (match.index > lastIndex) {
      parts.push({
        type: 'text',
        content: content.slice(lastIndex, match.index),
      })
    }

    const spanIds = parseSpanRef(match[3])

    parts.push({
      type: 'citation',
      content: match[0],
      documentId: match[1],
      page: parseInt(match[2], 10),
      spanIds,
    })

    lastIndex = match.index + match[0].length
  }

  // Add remaining text
  if (lastIndex < content.length) {
    parts.push({
      type: 'text',
      content: content.slice(lastIndex),
    })
  }

  return parts
}

function extractJsonCandidate(content: string): string | null {
  const trimmed = content.trim()
  if (!trimmed) return null

  // Handle fenced code blocks
  if (trimmed.startsWith('```')) {
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
    if (fenceMatch?.[1]) {
      return fenceMatch[1].trim()
    }
  }

  return trimmed
}

function getProseFromJson(parsed: Record<string, unknown> | unknown[]): string | null {
  if (!parsed || typeof parsed !== 'object') return null
  if (!Array.isArray(parsed)) {
    const summary = parsed.summary
    if (typeof summary === 'string' && summary.trim()) {
      return summary.trim()
    }
    const narrative = parsed.narrative
    if (Array.isArray(narrative)) {
      const paragraphs = narrative
        .map((entry) => (typeof entry === 'object' && entry && 'text' in entry ? entry.text : null))
        .filter((text) => typeof text === 'string')
        .map((text) => text.trim())
        .filter(Boolean)
      if (paragraphs.length > 0) {
        return paragraphs.join('\n\n')
      }
    }
  }
  return null
}

function tryParseJson(content: string): JsonRenderResult {
  const candidate = extractJsonCandidate(content)
  if (!candidate) return { parsed: null, prose: null }

  const firstChar = candidate[0]
  if (firstChar !== '{' && firstChar !== '[') {
    return { parsed: null, prose: null }
  }

  try {
    const parsed = JSON.parse(candidate) as Record<string, unknown> | unknown[]
    return { parsed, prose: getProseFromJson(parsed) }
  } catch {
    return { parsed: null, prose: null }
  }
}

/**
 * Map tool names to user-friendly descriptions
 */
function getToolDescription(toolName: string, status: 'running' | 'complete'): string {
  const descriptions: Record<string, { running: string; complete: string }> = {
    search_documents: { running: 'Searching', complete: 'Searched' },
    get_corpus_index: { running: 'Loading document index', complete: 'Loaded document index' },
    view_page: { running: 'Viewing page', complete: 'Viewed page' },
    get_page_text: { running: 'Reading page', complete: 'Read page' },
    keyword_search: { running: 'Keyword search', complete: 'Keyword search' },
  }
  return descriptions[toolName]?.[status] ?? toolName
}

/**
 * Format tool input for display - returns clean user-friendly text
 */
function formatToolInput(toolName: string, input: Record<string, unknown>): string {
  switch (toolName) {
    case 'get_corpus_index':
      return ''  // No need to show matter_id
    case 'search_documents':
    case 'keyword_search':
      return input.query ? `"${input.query}"` : ''
    case 'view_page':
    case 'get_page_text':
      return input.page_number ? `${input.page_number}` : ''
    default:
      return ''  // Hide unknown tool inputs rather than showing raw JSON
  }
}

/**
 * Expandable reasoning trace showing tool calls during analysis
 */
function ReasoningTrace({
  toolCalls,
  isComplete,
}: {
  toolCalls: Array<{
    name: string
    input: Record<string, unknown>
    status: 'running' | 'complete'
    preview?: string
    startTime?: number
    endTime?: number
  }>
  isComplete: boolean
}) {
  const [isExpanded, setIsExpanded] = useState(false)

  // Calculate summary status
  const statusText = useMemo(() => {
    if (!isComplete && toolCalls.some((tc) => tc.status === 'running')) {
      return 'Searching documents'
    }
    return 'Searched documents'
  }, [toolCalls, isComplete])

  // Calculate total time if all tools are complete
  const totalTime = useMemo(() => {
    if (!toolCalls.length) return null
    const starts = toolCalls.filter(t => t.startTime).map(t => t.startTime!)
    const ends = toolCalls.filter(t => t.endTime).map(t => t.endTime!)
    if (!starts.length || !ends.length) return null
    const elapsed = (Math.max(...ends) - Math.min(...starts)) / 1000
    return elapsed >= 0.1 ? `${elapsed.toFixed(1)}s` : null
  }, [toolCalls])

  if (toolCalls.length === 0) return null

  return (
    <div className="bg-orchard-cream/50 rounded-lg border border-orchard-sage/20 overflow-hidden">
      {/* Summary header - always visible */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        aria-expanded={isExpanded}
        aria-label="Toggle reasoning trace details"
        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-orchard-text hover:bg-orchard-cream/80 transition-colors"
      >
        {isExpanded ? (
          <ChevronDown className="h-4 w-4 text-orchard-moss" />
        ) : (
          <ChevronRight className="h-4 w-4 text-orchard-moss" />
        )}
        <Leaf className="h-4 w-4 text-orchard-forest" />
        <span className="font-medium">{statusText}</span>
        {!isComplete && <Loader className="h-3 w-3 animate-spin text-orchard-moss ml-auto" />}
      </button>

      {/* Expanded details */}
      {isExpanded && (
        <div className="px-3 pb-3 space-y-1 border-t border-orchard-sage/20 pt-2">
          {toolCalls.map((tool, idx) => (
            <div
              key={`${tool.name}-${idx}`}
              className="flex items-start gap-2 text-xs text-orchard-text-muted pl-6"
            >
              <span className="text-orchard-sage mt-0.5">
                {idx === toolCalls.length - 1 ? '└' : '├'}
              </span>
              <div className="flex-1">
                <span className="text-orchard-text">
                  {getToolDescription(tool.name, tool.status)}
                  {formatToolInput(tool.name, tool.input) && `: ${formatToolInput(tool.name, tool.input)}`}
                </span>
                {tool.preview && (
                  <span className="text-orchard-moss ml-2">({tool.preview})</span>
                )}
              </div>
            </div>
          ))}
          {totalTime && (
            <div className="flex items-start gap-2 text-xs text-orchard-text-muted pl-6">
              <span className="text-orchard-sage">└</span>
              <span>{totalTime}</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Expandable citation retrieval trace showing progress
 */
function CitationTrace({
  steps,
  status,
  citationCount,
}: {
  steps: CitationStep[]
  status: 'idle' | 'running' | 'complete' | 'error'
  citationCount?: number
}) {
  const [isExpanded, setIsExpanded] = useState(false)

  // Calculate summary status text
  const statusText = useMemo(() => {
    if (status === 'running') {
      return 'Retrieving citations...'
    }
    if (status === 'error') {
      return 'Citation retrieval failed'
    }
    if (citationCount !== undefined) {
      return `Retrieved ${citationCount} citation${citationCount !== 1 ? 's' : ''}`
    }
    return 'Retrieved citations'
  }, [status, citationCount])

  // Calculate total time from steps
  const totalTime = useMemo(() => {
    if (steps.length < 2) return null
    const elapsed = (steps[steps.length - 1].timestamp - steps[0].timestamp) / 1000
    return elapsed >= 0.1 ? `${elapsed.toFixed(1)}s` : null
  }, [steps])

  // Don't render if no steps and not running
  if (steps.length === 0 && status !== 'running') return null

  const isComplete = status === 'complete' || status === 'error'

  return (
    <div className="bg-orchard-cream/50 rounded-lg border border-orchard-sage/20 overflow-hidden">
      {/* Summary header - always visible */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        aria-expanded={isExpanded}
        aria-label="Toggle citation retrieval details"
        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-orchard-text hover:bg-orchard-cream/80 transition-colors"
      >
        {isExpanded ? (
          <ChevronDown className="h-4 w-4 text-orchard-moss" />
        ) : (
          <ChevronRight className="h-4 w-4 text-orchard-moss" />
        )}
        <BookOpen className="h-4 w-4 text-orchard-forest" />
        <span className="font-medium">{statusText}</span>
        {!isComplete && <Loader className="h-3 w-3 animate-spin text-orchard-moss ml-auto" />}
      </button>

      {/* Expanded details */}
      {isExpanded && steps.length > 0 && (
        <div className="px-3 pb-3 space-y-1 border-t border-orchard-sage/20 pt-2">
          {steps.map((step, idx) => (
            <div
              key={`step-${idx}`}
              className="flex items-start gap-2 text-xs text-orchard-text-muted pl-6"
            >
              <span className="text-orchard-sage mt-0.5">
                {idx === steps.length - 1 && !totalTime ? '└' : '├'}
              </span>
              <span className="text-orchard-text">{step.message}</span>
            </div>
          ))}
          {totalTime && (
            <div className="flex items-start gap-2 text-xs text-orchard-text-muted pl-6">
              <span className="text-orchard-sage">└</span>
              <span>{totalTime}</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Renders prose with citation chips after each sentence
 */
const SimpleCitationView = memo(function SimpleCitationView({
  content,
  citations,
  onRedoCitations,
}: {
  content: string
  citations: SimpleCitation[]
  onRedoCitations?: () => void
}) {
  // Build a map of sentence positions using sentence_text from citations
  const sentencePositions = useMemo(() => {
    // DEBUG: Log input data
    console.log('[SimpleCitationView] Processing citations:', {
      contentLength: content.length,
      citationsCount: citations.length,
      sentenceIndices: citations.map(c => c.sentence_index),
      hasRefs: citations.map(c => ({ idx: c.sentence_index, refsCount: c.refs?.length || 0 })),
    })
    
    const positions: { start: number; end: number; citation: SimpleCitation | null }[] = []
    let lastEnd = 0

    // Sort citations by sentence_index
    const sortedCitations = [...citations].sort((a, b) => a.sentence_index - b.sentence_index)

    for (const citation of sortedCitations) {
      if (!citation.sentence_text) {
        console.warn('[SimpleCitationView] Citation missing sentence_text:', citation)
        continue
      }

      // Find this sentence in the content
      const start = content.indexOf(citation.sentence_text, lastEnd)
      if (start === -1) {
        // Fallback: try from beginning
        const fallbackStart = content.indexOf(citation.sentence_text)
        if (fallbackStart !== -1) {
          console.warn(
            '[SimpleCitationView] Position mismatch - sentence found at different location:',
            { sentenceText: citation.sentence_text.slice(0, 50), expected: lastEnd, found: fallbackStart }
          )
          positions.push({
            start: fallbackStart,
            end: fallbackStart + citation.sentence_text.length,
            citation,
          })
        } else {
          // FAILED to find sentence anywhere in content
          console.error('[SimpleCitationView] FAILED to find sentence in content:', {
            sentenceIndex: citation.sentence_index,
            sentenceText: citation.sentence_text.slice(0, 80),
            searchingFrom: lastEnd,
            contentPreview: content.slice(0, 200),
          })
        }
        continue
      }

      // If there's a gap before this sentence, add it as uncited text
      if (start > lastEnd) {
        positions.push({
          start: lastEnd,
          end: start,
          citation: null,
        })
      }

      positions.push({
        start,
        end: start + citation.sentence_text.length,
        citation,
      })
      lastEnd = start + citation.sentence_text.length
    }

    // Add any remaining text after the last citation
    if (lastEnd < content.length) {
      positions.push({
        start: lastEnd,
        end: content.length,
        citation: null,
      })
    }

    // DEBUG: Log results
    const citedCount = positions.filter(p => p.citation !== null).length
    const uncitedCount = positions.filter(p => p.citation === null).length
    console.log('[SimpleCitationView] Calculated positions:', {
      totalPositions: positions.length,
      citedSegments: citedCount,
      uncitedGaps: uncitedCount,
      coverage: `${citedCount} of ${citations.length} citations placed`,
    })

    return positions
  }, [content, citations])

  // If no positions calculated, fall back to rendering plain content
  if (sentencePositions.length === 0) {
    return (
      <div className="space-y-2">
        <div className="prose-sm max-w-none whitespace-pre-wrap">{content}</div>
        {onRedoCitations && (
          <div className="flex justify-end">
            <button
              onClick={onRedoCitations}
              className="text-xs text-orchard-text-muted hover:text-orchard-forest transition-colors flex items-center gap-1 px-2 py-1 rounded hover:bg-orchard-cream/50"
              aria-label="Re-run citation retrieval"
            >
              <RotateCcw className="h-3 w-3" />
              Redo citations
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <div className="prose-sm max-w-none whitespace-pre-wrap">
        {sentencePositions.map((pos) => {
          const text = content.slice(pos.start, pos.end)
          const citation = pos.citation

          return (
            <span key={`pos-${pos.start}-${pos.end}`}>
              {text}
              {citation?.refs?.map((ref, refIdx) => (
                <CitationChip
                  key={`${ref.document_id}-${ref.page}-${refIdx}`}
                  documentId={ref.document_id}
                  page={ref.page}
                  spanIds={ref.span_ids}
                  variant="small"
                  className="ml-1"
                />
              ))}
              {citation?.not_found && (
                <span
                  className="ml-1 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] bg-red-100 text-red-700 cursor-help"
                  role="status"
                  aria-label="No citation found for this sentence"
                  title="No supporting evidence found in retrieved documents"
                >
                  [?]
                </span>
              )}
            </span>
          )
        })}
      </div>

      {/* Redo Citations button */}
      {onRedoCitations && (
        <div className="flex justify-end">
          <button
            onClick={onRedoCitations}
            className="text-xs text-orchard-text-muted hover:text-orchard-forest transition-colors flex items-center gap-1 px-2 py-1 rounded hover:bg-orchard-cream/50"
            aria-label="Re-run citation retrieval"
          >
            <RotateCcw className="h-3 w-3" />
            Redo citations
          </button>
        </div>
      )}
    </div>
  )
})

/**
 * Renders cited prose from Anthropic's native citation feature.
 * Each CitedBlock is a text segment, some with inline citations that map to spans.
 */
const InlineCitationView = memo(function InlineCitationView({
  citedBlocks,
}: {
  citedBlocks: CitedBlock[]
}) {
  return (
    <div className="prose prose-sm max-w-none">
      {citedBlocks.map((block, blockIdx) => {
        // Aggregate citations by page for chip display
        const chips: Array<{ documentId: string; page: number; spanIds: string[] }> = []

        if (block.citations && block.citations.length > 0) {
          const byPage = new Map<string, { documentId: string; page: number; spanIds: string[] }>()
          for (const cit of block.citations) {
            const key = `${cit.documentId}:${cit.page}`
            const entry = byPage.get(key) || {
              documentId: cit.documentId,
              page: cit.page,
              spanIds: [],
            }
            for (const sid of cit.spanIds) {
              if (!entry.spanIds.includes(sid)) {
                entry.spanIds.push(sid)
              }
            }
            byPage.set(key, entry)
          }
          chips.push(...Array.from(byPage.values()))
        }

        return (
          <span key={blockIdx}>
            <span className="whitespace-pre-wrap">{block.text}</span>
            {chips.length > 0 && (
              <span className="inline-flex flex-wrap gap-0.5 mx-0.5 align-baseline">
                {chips.map((chip, chipIdx) => (
                  <CitationChip
                    key={`${chip.documentId}-${chip.page}-${chipIdx}`}
                    documentId={chip.documentId}
                    page={chip.page}
                    spanIds={chip.spanIds}
                    variant="small"
                  />
                ))}
              </span>
            )}
          </span>
        )
      })}
    </div>
  )
})

const SheldonCitationView = memo(function SheldonCitationView({
  paragraphs,
  onRedoCitations,
}: {
  paragraphs: SheldonParagraph[]
  onRedoCitations?: () => void
}) {
  // Collect all span IDs from all paragraphs
  const allSpanIds = useMemo(() => {
    const ids = new Set<string>()
    for (const p of paragraphs) {
      for (const spanId of p.spanIds || []) {
        ids.add(spanId)
      }
    }
    return Array.from(ids)
  }, [paragraphs])

  // Look up span metadata (documentId, page) for all span IDs
  const [spanLookup, setSpanLookup] = useState<Map<string, { documentId: string; page: number }>>(
    () => new Map()
  )

  useEffect(() => {
    let isActive = true
    if (allSpanIds.length === 0) {
      setSpanLookup(new Map())
      return () => {
        isActive = false
      }
    }

    spansAPI
      .lookup(allSpanIds)
      .then((spans) => {
        if (!isActive) return
        const map = new Map<string, { documentId: string; page: number }>()
        spans.forEach((span) => {
          if (span?.spanId && span?.documentId && span?.page) {
            map.set(span.spanId, { documentId: span.documentId, page: span.page })
          }
        })
        setSpanLookup(map)
      })
      .catch((err) => {
        if (!isActive) return
        console.error('[SheldonCitationView] Failed to lookup spans:', err)
        setSpanLookup(new Map())
      })

    return () => {
      isActive = false
    }
  }, [allSpanIds])

  return (
    <div className="space-y-3">
      {paragraphs.map((para) => {
        // Aggregate span IDs by page for this paragraph
        const byPage = new Map<string, { documentId: string; page: number; spanIds: string[] }>()

        for (const spanId of para.spanIds || []) {
          const mapping = spanLookup.get(spanId)
          if (!mapping) continue
          const key = `${mapping.documentId}:${mapping.page}`
          const entry = byPage.get(key) || {
            documentId: mapping.documentId,
            page: mapping.page,
            spanIds: [],
          }
          if (!entry.spanIds.includes(spanId)) {
            entry.spanIds.push(spanId)
          }
          byPage.set(key, entry)
        }

        // Sort by number of spans (most supporting first), limit to 10 page chips
        const chips = Array.from(byPage.values())
          .sort((a, b) => b.spanIds.length - a.spanIds.length)
          .slice(0, 10)

        return (
          <div key={`para-${para.index}`} className="prose-sm max-w-none">
            <span className="whitespace-pre-wrap">{para.text}</span>
            {chips.length > 0 && (
              <span className="inline-flex flex-wrap gap-1 ml-2">
                {chips.map((chip, chipIdx) => (
                  <CitationChip
                    key={`${chip.documentId}-${chip.page}-${chipIdx}`}
                    documentId={chip.documentId}
                    page={chip.page}
                    spanIds={chip.spanIds}
                    variant="small"
                  />
                ))}
              </span>
            )}
          </div>
        )
      })}

      {onRedoCitations && (
        <div className="flex justify-end">
          <button
            onClick={onRedoCitations}
            className="text-xs text-orchard-text-muted hover:text-orchard-forest transition-colors flex items-center gap-1 px-2 py-1 rounded hover:bg-orchard-cream/50"
            aria-label="Re-run citation retrieval"
          >
            <RotateCcw className="h-3 w-3" />
            Redo citations
          </button>
        </div>
      )}
    </div>
  )
})

/**
 * Format a list of page numbers into compact ranges.
 * e.g. [1,2,3,5,6,8] => "1-3, 5-6, 8"
 */
function formatPageList(pages: number[]): string {
  if (!pages.length) return ''
  const sorted = [...pages].sort((a, b) => a - b)
  const ranges: string[] = []
  let start = sorted[0], end = sorted[0]
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === end + 1) {
      end = sorted[i]
    } else {
      ranges.push(start === end ? `${start}` : `${start}-${end}`)
      start = end = sorted[i]
    }
  }
  ranges.push(start === end ? `${start}` : `${start}-${end}`)
  return ranges.join(', ')
}

/**
 * Collapsible summary of search results showing documents and page ranges.
 */
function SearchResultsSummary({ results }: { results: { total_pages: number; documents: Array<{ title: string; documentId: string; pages: number[] }> } }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className="mb-3 rounded-lg border border-orchard/50 bg-orchard-cream/50 text-xs">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-orchard-text-muted hover:text-orchard-bark transition-colors"
      >
        {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        <span>Found {results.total_pages} pages across {results.documents.length} document{results.documents.length !== 1 ? 's' : ''}</span>
      </button>
      {expanded && (
        <div className="px-3 pb-2 space-y-1">
          {results.documents.map((doc) => (
            <div key={doc.documentId} className="text-orchard-text-muted">
              <span className="font-medium text-orchard-bark">{doc.title}</span>
              <span className="ml-1">({doc.pages.length} pages): {formatPageList(doc.pages)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function Message({
  message,
  mode = 'facts',
  onRetry,
  onRerunCitations,
}: MessageProps) {
  const isUser = message.role === 'user'
  const isAssistant = message.role === 'assistant'
  const hasStructuredSheldonContent =
    (message.citedBlocks?.length ?? 0) > 0 || (message.sheldonParagraphs?.length ?? 0) > 0

  // Parse content for inline citations (only for assistant messages)
  const parsedContent = useMemo(() => {
    if (!isAssistant || !message.content || (mode === 'sheldon' && hasStructuredSheldonContent)) return null
    return parseContent(message.content)
  }, [isAssistant, message.content, mode, hasStructuredSheldonContent])

  const jsonRender = useMemo(() => {
    if (!isAssistant || !message.content) return { parsed: null, prose: null }
    return tryParseJson(message.content)
  }, [isAssistant, message.content])

  return (
    <div className={`group flex items-start gap-3 ${isUser ? 'flex-row-reverse' : ''}`}>
      {/* Avatar */}
      <div
        className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full ${
          isUser
            ? 'bg-orchard-bark text-white'
            : 'bg-orchard-forest text-white'
        }`}
      >
        {isUser ? <User className="h-4 w-4" /> : <Leaf className="h-4 w-4" />}
      </div>

      {/* Message content */}
      <div className={`flex flex-col gap-2 max-w-[85%] ${isUser ? 'items-end' : 'items-start'}`}>
        {/* Reasoning trace - show expandable tool activity */}
        {isAssistant && message.toolCalls && message.toolCalls.length > 0 && (
          <ReasoningTrace
            toolCalls={message.toolCalls}
            isComplete={!!message.content}
          />
        )}

        {/* Citation trace - show expandable citation retrieval progress */}
        {isAssistant && (message.citationSteps?.length || message.citationStatus === 'running') && (
          <CitationTrace
            steps={message.citationSteps || []}
            status={message.citationStatus || 'idle'}
            citationCount={message.simpleCitations?.length}
          />
        )}

        {/* Search results summary - collapsible block showing pages found */}
        {isAssistant && message.searchResults && (
          <SearchResultsSummary results={message.searchResults} />
        )}

        {/* Main message bubble with retry button */}
        {message.content && (
          <div className="flex items-center gap-2">
            <div
              className={`rounded-2xl px-4 py-3 shadow-orchard ${
                isUser
                  ? 'bg-orchard-forest text-white rounded-br-md'
                  : 'bg-orchard-parchment text-orchard-text rounded-bl-md'
              }`}
            >
            {isAssistant && mode === 'sheldon' && message.citedBlocks && message.citedBlocks.length > 0 ? (
              <InlineCitationView citedBlocks={message.citedBlocks} />
            ) : isAssistant && mode === 'sheldon' && message.sheldonParagraphs && message.sheldonParagraphs.length > 0 ? (
              <SheldonCitationView
                paragraphs={message.sheldonParagraphs}
                onRedoCitations={onRerunCitations ? () => onRerunCitations(message.id) : undefined}
              />
            ) : isAssistant && message.simpleCitations && message.simpleCitations.length > 0 ? (
              // Render with citation chips after sentences
              <SimpleCitationView
                content={message.content}
                citations={message.simpleCitations}
                onRedoCitations={onRerunCitations ? () => onRerunCitations(message.id) : undefined}
              />
            ) : isAssistant && jsonRender.parsed ? (
              <div className="space-y-2">
                {jsonRender.prose ? (
                  <p className="whitespace-pre-wrap">{jsonRender.prose}</p>
                ) : (
                  <p className="whitespace-pre-wrap">Structured output received.</p>
                )}
                <details className="text-xs">
                  <summary className="cursor-pointer text-orchard-text-muted">
                    Structured output (JSON)
                  </summary>
                  <pre className="mt-2 whitespace-pre-wrap rounded bg-orchard-cream/50 p-2 text-[11px] text-orchard-text-muted">
                    {JSON.stringify(jsonRender.parsed, null, 2)}
                  </pre>
                </details>
              </div>
            ) : isAssistant && parsedContent ? (
              // Legacy: render with inline citations from [[cite:...]] markers
              <div className="prose prose-sm max-w-none">
                {parsedContent.map((part, index) => {
                  if (part.type === 'citation' && part.documentId && part.page) {
                    return (
                      <CitationChip
                        key={index}
                        documentId={part.documentId}
                        page={part.page}
                        spanIds={part.spanIds}
                        className="mx-0.5"
                      />
                    )
                  }
                  // Render text with basic formatting
                  return (
                    <span key={index} className="whitespace-pre-wrap">
                      {renderFormattedText(part.content)}
                    </span>
                  )
                })}
              </div>
            ) : (
              <p className="whitespace-pre-wrap">{message.content}</p>
            )}
            </div>

            {/* Retry button for user messages */}
            {isUser && onRetry && (
              <button
                onClick={() => onRetry(message.id)}
                className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-2 text-orchard-text-muted hover:text-orchard-moss rounded transition-all focus:outline-none focus:ring-2 focus:ring-orchard-moss"
                aria-label="Resend this message"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            )}
          </div>
        )}

        {/* Facts are now displayed in the FactsPanel sidebar, not inline in chat */}

        {/* Retrieve Citations button removed — citations are now inline from cited generation */}

        {/* Legacy citations footer removed - SimpleCitations now handles all inline citations */}
      </div>
    </div>
  )
}
