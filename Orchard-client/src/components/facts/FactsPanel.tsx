'use client'

import { useState, useCallback, useEffect, useRef } from 'react'
import { useOrchard } from '@/context/OrchardContext'
import {
  factQueriesAPI,
  factsAPI,
  chatAPI,
  queryAPI,
  agentAPI,
  SectionInfo,
  Fact,
  ReportSection,
  RetrievedResource,
  AgentFactExtractionCompleteEvent,
} from '@/lib/api'
import { useFactExtraction } from '@/lib/useFactExtraction'
import { FactCard } from '@/components/chat/FactCard'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader,
  CheckCircle,
  FileSearch,
  Plus,
  Trash2,
  BookOpen,
  FolderPlus,
} from '@/components/ui/Icons'
import { cn } from '@/lib/utils'

interface FactsPanelProps {
  threadId?: string | null
  matterId: string
  sections?: ReportSection[]
  onFactsChanged?: () => void
  onEnsureThread?: () => Promise<string>  // Create thread if needed, return threadId
}

export function FactsPanel({
  threadId,
  matterId,
  sections = [],
  onFactsChanged,
  onEnsureThread,
}: FactsPanelProps) {
  const { selectedModel, selectedDocumentIds } = useOrchard()

  // Keep threadId in a ref for async callbacks
  const threadIdRef = useRef(threadId)
  useEffect(() => {
    threadIdRef.current = threadId
  }, [threadId])

  // Panel expansion state
  const [isExpanded, setIsExpanded] = useState(true)
  const [extractionExpanded, setExtractionExpanded] = useState(true)
  const [factsExpanded, setFactsExpanded] = useState(true)

  // Section selection and extraction
  const [availableSections, setAvailableSections] = useState<SectionInfo[]>([])
  const [sectionsLoading, setSectionsLoading] = useState(false)
  const [selectedSection, setSelectedSection] = useState<string>('')

  // Facts state
  const [facts, setFacts] = useState<Fact[]>([])
  const [factsLoading, setFactsLoading] = useState(false)

  // Multi-select state
  const [selectedFactIds, setSelectedFactIds] = useState<Set<string>>(new Set())
  const [selectMode, setSelectMode] = useState(false)

  // Add custom fact
  const [showAddFact, setShowAddFact] = useState(false)
  const [newFactText, setNewFactText] = useState('')
  const [isAddingFact, setIsAddingFact] = useState(false)

  // Batch operations
  const [batchActionLoading, setBatchActionLoading] = useState(false)
  const [showBatchAssign, setShowBatchAssign] = useState(false)

  // Citation retrieval state
  const [citationLoadingFactIds, setCitationLoadingFactIds] = useState<Set<string>>(new Set())

  // Fact extraction hook
  const {
    state: extractionState,
    extractSection,
    stop: stopExtraction,
    reset: resetExtraction,
  } = useFactExtraction({
    matterId,
    model: selectedModel,
    onError: (err) => console.error('[FactsPanel] Extraction error:', err),
    onSectionComplete: async (sectionCode, extractedFacts) => {
      // Auto-save facts when extraction completes (uses ref for latest threadId)
      if (extractedFacts.length > 0 && threadIdRef.current) {
        await saveExtractedFacts(extractedFacts, sectionCode)
      }
    },
  })

  // Helper to title-case section names
  const formatSectionName = (code: string) => {
    return code
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase())
  }

  // Load available sections
  useEffect(() => {
    const loadSections = async () => {
      setSectionsLoading(true)
      try {
        const list = await factQueriesAPI.listSections()
        setAvailableSections(list)
        // Auto-select first section
        if (list.length > 0 && !selectedSection) {
          setSelectedSection(list[0].sectionCode)
        }
      } catch (err) {
        console.error('[FactsPanel] Failed to load sections:', err)
      } finally {
        setSectionsLoading(false)
      }
    }
    loadSections()
  }, [])

  // Load facts when thread changes
  useEffect(() => {
    if (!threadId) {
      setFacts([])
      return
    }

    const loadFacts = async () => {
      setFactsLoading(true)
      try {
        const factList = await factsAPI.listByThread(threadId)
        setFacts(factList)
      } catch (err) {
        console.error('[FactsPanel] Failed to load facts:', err)
      } finally {
        setFactsLoading(false)
      }
    }
    loadFacts()
  }, [threadId])

  // Save extracted facts to database
  const saveExtractedFacts = useCallback(async (extractedFacts: { statement: string; confidence: string; retrieved_pages?: { document_id: string; page: number; document_title?: string }[]; query_code?: string }[], sectionCode: string) => {
    // Use ref to get latest threadId (handles race condition with thread creation)
    const currentThreadId = threadIdRef.current
    if (!currentThreadId || !matterId) return

    console.log('[FactsPanel] saveExtractedFacts called with', extractedFacts.length, 'facts')
    console.log('[FactsPanel] First fact query_code:', extractedFacts[0]?.query_code)

    try {
      // Create a hidden system message to anchor the facts (not shown in chat)
      const message = await chatAPI.addMessage(
        currentThreadId,
        'system',
        `fact_extraction:${sectionCode}`,
        { source: 'section_extractor', sectionCode, hidden: true }
      )

      // Save each fact with its retrieved pages and query code
      for (let i = 0; i < extractedFacts.length; i++) {
        const fact = extractedFacts[i]
        // Include query_code in sentenceId for retry functionality
        const queryPart = fact.query_code ? `-${fact.query_code}` : ''
        console.log('[FactsPanel] Saving fact', i, 'with query_code:', fact.query_code, '-> sentenceId:', `fq-${sectionCode}${queryPart}-${i}`)
        await factsAPI.create({
          messageId: message.id,
          threadId: currentThreadId,
          matterId,
          sentenceId: `fq-${sectionCode}${queryPart}-${i}`,
          originalText: fact.statement,
          citations: [],
          retrievedPages: fact.retrieved_pages,
        })
      }

      // Reload facts
      const factList = await factsAPI.listByThread(currentThreadId)
      setFacts(factList)
      onFactsChanged?.()
    } catch (err) {
      console.error('[FactsPanel] Failed to save facts:', err)
    }
  }, [matterId, onFactsChanged])

  // Handle section extraction (ensures thread exists first)
  const handleExtractSection = useCallback(async (sectionCode: string) => {
    // Ensure we have a thread to save facts to
    if (!threadId && onEnsureThread) {
      await onEnsureThread()
    }
    extractSection(sectionCode)
  }, [extractSection, threadId, onEnsureThread])

  // Selection handlers
  const toggleFactSelection = useCallback((factId: string) => {
    setSelectedFactIds(prev => {
      const next = new Set(prev)
      if (next.has(factId)) {
        next.delete(factId)
      } else {
        next.add(factId)
      }
      return next
    })
  }, [])

  const selectAllFacts = useCallback(() => {
    setSelectedFactIds(new Set(facts.map(f => f.id)))
  }, [facts])

  const deselectAllFacts = useCallback(() => {
    setSelectedFactIds(new Set())
  }, [])

  // Fact CRUD handlers
  const handleFactUpdate = useCallback(async (factId: string, updates: { editedText?: string; status?: Fact['status'] }) => {
    const updated = await factsAPI.update(factId, updates)
    setFacts(prev => prev.map(f => f.id === factId ? updated : f))
  }, [])

  const handleFactDelete = useCallback(async (factId: string) => {
    await factsAPI.remove(factId)
    setFacts(prev => prev.filter(f => f.id !== factId))
    setSelectedFactIds(prev => {
      const next = new Set(prev)
      next.delete(factId)
      return next
    })
  }, [])

  const handleFactAssignSections = useCallback(async (factId: string, sectionIds: string[]) => {
    const updated = await factsAPI.assignToSections(factId, sectionIds)
    setFacts(prev => prev.map(f => f.id === factId ? updated : f))
  }, [])

  // Add custom fact
  const handleAddCustomFact = useCallback(async () => {
    if (!newFactText.trim() || !threadId || !matterId) return

    setIsAddingFact(true)
    try {
      // Create a message for user-authored facts
      const message = await chatAPI.addMessage(
        threadId,
        'assistant',
        'User-added fact',
        { source: 'user_authored' }
      )

      await factsAPI.create({
        messageId: message.id,
        threadId,
        matterId,
        sentenceId: `user-${Date.now()}`,
        originalText: newFactText.trim(),
        citations: [],
      })

      // Reload facts
      const factList = await factsAPI.listByThread(threadId)
      setFacts(factList)
      setNewFactText('')
      setShowAddFact(false)
      onFactsChanged?.()
    } catch (err) {
      console.error('[FactsPanel] Failed to add fact:', err)
    } finally {
      setIsAddingFact(false)
    }
  }, [newFactText, threadId, matterId, onFactsChanged])

  // Batch delete
  const handleBatchDelete = useCallback(async () => {
    if (selectedFactIds.size === 0) return
    if (!window.confirm(`Delete ${selectedFactIds.size} selected fact(s)?`)) return

    setBatchActionLoading(true)
    try {
      for (const factId of Array.from(selectedFactIds)) {
        await factsAPI.remove(factId)
      }
      setFacts(prev => prev.filter(f => !selectedFactIds.has(f.id)))
      setSelectedFactIds(new Set())
      onFactsChanged?.()
    } catch (err) {
      console.error('[FactsPanel] Batch delete failed:', err)
    } finally {
      setBatchActionLoading(false)
    }
  }, [selectedFactIds, onFactsChanged])

  // Batch assign sections
  const handleBatchAssignSection = useCallback(async (sectionId: string) => {
    if (selectedFactIds.size === 0) return

    setBatchActionLoading(true)
    try {
      const updates = await Promise.all(
        Array.from(selectedFactIds).map(async (factId) => {
          const fact = facts.find(f => f.id === factId)
          const currentSectionIds = fact?.sectionAssignments?.map(a => a.sectionId) || []
          if (!currentSectionIds.includes(sectionId)) {
            return factsAPI.assignToSections(factId, [...currentSectionIds, sectionId])
          }
          return fact
        })
      )
      // Update local state with responses
      setFacts(prev => prev.map(f => {
        const updated = updates.find(u => u && u.id === f.id)
        return updated || f
      }))
      setShowBatchAssign(false)
    } catch (err) {
      console.error('[FactsPanel] Batch assign failed:', err)
    } finally {
      setBatchActionLoading(false)
    }
  }, [selectedFactIds, facts])

  // Citation retrieval for a single fact
  const handleGetCitations = useCallback(async (factId: string) => {
    console.log('[FactsPanel] handleGetCitations called for fact:', factId)

    const fact = facts.find(f => f.id === factId)
    if (!fact) {
      console.warn('[FactsPanel] Fact not found:', factId)
      return
    }
    console.log('[FactsPanel] Found fact:', fact.originalText.substring(0, 50))

    // Mark as loading
    setCitationLoadingFactIds(prev => new Set(prev).add(factId))
    console.log('[FactsPanel] Starting citation retrieval...')

    try {
      const factText = fact.editedText || fact.originalText
      let retrievedResources: RetrievedResource[] = []

      // Use stored pages if available (new behavior)
      if (fact.retrievedPages && fact.retrievedPages.length > 0) {
        console.log('[FactsPanel] Using stored retrievedPages:', fact.retrievedPages.length)
        retrievedResources = fact.retrievedPages.map(p => ({
          document_id: p.document_id,
          document_title: p.document_title,
          page: p.page,
          text_preview: '',
        }))
      } else {
        // Fallback: fresh search for facts without stored pages (legacy/manual facts)
        console.log('[FactsPanel] No stored pages, falling back to search')
        const docIds = Array.from(selectedDocumentIds)
        if (docIds.length === 0) {
          console.warn('[FactsPanel] No documents selected for citation retrieval')
          setCitationLoadingFactIds(prev => {
            const next = new Set(prev)
            next.delete(factId)
            return next
          })
          return
        }

        const searchPromises = docIds.map(docId =>
          queryAPI.search(factText, docId, 3).catch(err => {
            console.warn(`[FactsPanel] Search failed for doc ${docId}:`, err)
            return { query: '', textChunks: [], images: [] }
          })
        )
        const searchResults = await Promise.all(searchPromises)
        console.log('[FactsPanel] Search results:', searchResults.map(r => ({ chunks: r.textChunks?.length || 0 })))

        for (const result of searchResults) {
          if (result.textChunks) {
            for (const chunk of result.textChunks) {
              const page = chunk.provenance?.pages?.[0] ?? 0
              const spanId = chunk.provenance?.spans?.[0]
              retrievedResources.push({
                document_id: chunk.document_id,
                document_title: chunk.document_title,
                page,
                span_id: spanId,
                text_preview: chunk.text,
              })
            }
          }
        }
      }

      console.log('[FactsPanel] Total retrieved resources:', retrievedResources.length)

      if (retrievedResources.length === 0) {
        console.log('[FactsPanel] No relevant resources found for fact - exiting')
        setCitationLoadingFactIds(prev => {
          const next = new Set(prev)
          next.delete(factId)
          return next
        })
        return
      }

      // Call citation retrieval endpoint
      console.log('[FactsPanel] Calling citation retrieval with', retrievedResources.length, 'resources')
      let foundCitations: Fact['citations'] = []

      await agentAPI.retrieveCitations(
        factText,
        retrievedResources,
        (event) => {
          console.log('[FactsPanel] Citation event:', event.event, event)
          if (event.event === 'done' && event.citations) {
            // Map SimpleCitation refs to Fact citation format
            for (const citation of event.citations) {
              if (citation.refs) {
                for (const ref of citation.refs) {
                  // Find document title from retrieved resources
                  const resource = retrievedResources.find(r => r.document_id === ref.document_id)
                  foundCitations.push({
                    document_id: ref.document_id,
                    document_title: resource?.document_title,
                    page: ref.page,
                    span_id: ref.span_ids?.[0],
                  })
                }
              }
            }
          }
        },
        { granularity: 'sentence', mode: 'fact' }
      )

      // Update fact with citations
      if (foundCitations.length > 0) {
        const updated = await factsAPI.update(factId, { citations: foundCitations })
        setFacts(prev => prev.map(f => f.id === factId ? updated : f))
      }
    } catch (err) {
      console.error('[FactsPanel] Citation retrieval failed:', err)
    } finally {
      setCitationLoadingFactIds(prev => {
        const next = new Set(prev)
        next.delete(factId)
        return next
      })
    }
  }, [facts, selectedDocumentIds])

  const handleBatchGetCitations = useCallback(async () => {
    if (selectedFactIds.size === 0) return

    // Fire all citation retrievals with 200ms stagger to avoid overwhelming the API
    const factIds = Array.from(selectedFactIds)
    const promises = factIds.map((factId, i) =>
      new Promise<void>(resolve => {
        setTimeout(() => {
          handleGetCitations(factId).finally(resolve)
        }, i * 200)
      })
    )
    await Promise.all(promises)
  }, [selectedFactIds, handleGetCitations])

  // Retry extraction for a single fact's query
  const [retryingFactIds, setRetryingFactIds] = useState<Set<string>>(new Set())

  const handleRetryFact = useCallback(async (factId: string) => {
    console.log('[FactsPanel] handleRetryFact called with factId:', factId)

    const fact = facts.find(f => f.id === factId)
    if (!fact) {
      console.warn('[FactsPanel] Fact not found:', factId)
      return
    }

    console.log('[FactsPanel] Found fact, sentenceId:', fact.sentenceId)

    // Parse sentenceId to extract section and query codes
    // Format: fq-{sectionCode}-{queryCode}-{index} or fq-{sectionCode}-{index}
    const parts = fact.sentenceId.split('-')
    console.log('[FactsPanel] SentenceId parts:', parts)

    if (parts.length < 3 || parts[0] !== 'fq') {
      console.warn('[FactsPanel] Cannot parse sentenceId for retry:', fact.sentenceId)
      return
    }

    const sectionCode = parts[1]
    // If there are 4+ parts, the query code is parts[2], otherwise no query code
    const queryCode = parts.length >= 4 ? parts[2] : null

    console.log('[FactsPanel] Parsed sectionCode:', sectionCode, 'queryCode:', queryCode)

    if (!queryCode) {
      console.warn('[FactsPanel] No query code in sentenceId, cannot retry:', fact.sentenceId)
      return
    }

    // Look up the query
    const queries = await factQueriesAPI.list(sectionCode)
    const query = queries.find(q => q.queryCode === queryCode)
    if (!query) {
      console.warn('[FactsPanel] Query not found:', queryCode)
      return
    }

    const currentThreadId = threadIdRef.current
    if (!currentThreadId || !matterId) return

    setRetryingFactIds(prev => new Set(prev).add(factId))

    try {
      // Run extraction for this single query
      let extractedFacts: { statement: string; confidence: string }[] = []
      let retrievedPages: { document_id: string; page: number; document_title?: string }[] = []

      for await (const event of agentAPI.streamFactExtraction(
        { fact_query_id: query.id, matter_id: matterId, model: selectedModel }
      )) {
        if (event.event === 'fact_extraction_complete') {
          const completeEvent = event as { facts: { statement: string; confidence: string }[]; retrieved_pages?: { document_id: string; page: number; document_title?: string }[] }
          extractedFacts = completeEvent.facts || []
          retrievedPages = completeEvent.retrieved_pages || []
        }
      }

      // Save the new facts (may create duplicates, which is fine)
      if (extractedFacts.length > 0) {
        const message = await chatAPI.addMessage(
          currentThreadId,
          'system',
          `fact_retry:${queryCode}`,
          { source: 'fact_retry', queryCode, hidden: true }
        )

        for (let i = 0; i < extractedFacts.length; i++) {
          await factsAPI.create({
            messageId: message.id,
            threadId: currentThreadId,
            matterId,
            sentenceId: `fq-${sectionCode}-${queryCode}-retry-${i}`,
            originalText: extractedFacts[i].statement,
            citations: [],
            retrievedPages: retrievedPages,
          })
        }

        // Reload facts
        const factList = await factsAPI.listByThread(currentThreadId)
        setFacts(factList)
        onFactsChanged?.()
      }
    } catch (err) {
      console.error('[FactsPanel] Retry failed:', err)
    } finally {
      setRetryingFactIds(prev => {
        const next = new Set(prev)
        next.delete(factId)
        return next
      })
    }
  }, [facts, matterId, selectedModel, onFactsChanged])

  const isExtracting = extractionState?.status === 'running' || extractionState?.status === 'loading'

  if (!isExpanded) {
    return (
      <div className="border-r border-orchard bg-orchard-cream/50">
        <button
          onClick={() => setIsExpanded(true)}
          className="w-full flex items-center justify-center p-2 text-orchard-sage hover:text-orchard-forest hover:bg-orchard-moss/10 transition-colors"
          title="Show Facts Panel"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    )
  }

  return (
    <div className="w-96 flex-shrink-0 border-r border-orchard bg-orchard-cream/50 flex flex-col h-full overflow-hidden">
      {/* Panel header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-orchard">
        <div className="flex items-center gap-2">
          <FileSearch className="h-4 w-4 text-orchard-forest" />
          <span className="font-medium text-sm text-orchard-bark">Facts</span>
        </div>
        <button
          onClick={() => setIsExpanded(false)}
          className="p-1 rounded hover:bg-orchard-moss/20 text-orchard-sage hover:text-orchard-forest"
          title="Collapse panel"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Section Extraction */}
        <div className="border-b border-orchard">
          <button
            onClick={() => setExtractionExpanded(!extractionExpanded)}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-orchard-text-muted hover:bg-orchard-moss/10"
          >
            {extractionExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            <span>SECTION EXTRACTION</span>
            {isExtracting && <Loader className="h-3 w-3 animate-spin ml-auto" />}
          </button>

          {extractionExpanded && (
            <div className="px-3 pb-3 space-y-2">
              {sectionsLoading ? (
                <div className="flex justify-center py-2">
                  <Loader className="h-4 w-4 animate-spin text-orchard-sage" />
                </div>
              ) : availableSections.length === 0 ? (
                <p className="text-xs text-orchard-text-muted">No sections configured.</p>
              ) : (
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <select
                      value={selectedSection}
                      onChange={(e) => setSelectedSection(e.target.value)}
                      disabled={isExtracting}
                      className="w-full appearance-none rounded-lg border border-orchard bg-orchard-cream py-2 pl-3 pr-8 text-xs text-orchard-bark focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {availableSections.map((section) => (
                        <option key={section.sectionCode} value={section.sectionCode}>
                          {formatSectionName(section.sectionCode)} ({section.queryCount})
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-orchard-sage" />
                  </div>
                  <button
                    onClick={() => selectedSection && handleExtractSection(selectedSection)}
                    disabled={isExtracting || !selectedSection}
                    className={cn(
                      'px-3 py-1.5 text-xs font-medium rounded transition-colors',
                      'disabled:opacity-50 disabled:cursor-not-allowed',
                      isExtracting
                        ? 'bg-orchard-forest text-white'
                        : 'bg-orchard-forest text-white hover:bg-orchard-forest/90'
                    )}
                  >
                    {isExtracting ? 'Extracting...' : 'Extract'}
                  </button>
                </div>
              )}

              {/* Extraction progress - simplified user-facing status */}
              {extractionState && extractionState.queries.length > 0 && (
                <div className="mt-2">
                  {(() => {
                    const total = extractionState.queries.length
                    const completed = extractionState.queries.filter(q => q.status === 'complete' || q.status === 'error').length
                    const running = extractionState.queries.filter(q => q.status === 'running').length
                    const totalFacts = extractionState.facts.length
                    const isComplete = extractionState.status === 'complete'

                    return (
                      <div className="flex items-center gap-2 text-xs">
                        {isComplete ? (
                          <>
                            <CheckCircle className="h-3.5 w-3.5 text-green-600" />
                            <span className="text-orchard-text">
                              Found {totalFacts} fact{totalFacts !== 1 ? 's' : ''}
                            </span>
                          </>
                        ) : (
                          <>
                            <Loader className="h-3.5 w-3.5 animate-spin text-orchard-forest" />
                            <span className="text-orchard-text-muted">
                              {running > 0 ? 'Searching documents...' : 'Retrieving facts...'}
                            </span>
                            <span className="text-orchard-sage ml-auto">
                              {completed}/{total}
                            </span>
                          </>
                        )}
                        <button
                          onClick={isExtracting ? stopExtraction : resetExtraction}
                          className="ml-auto text-orchard-sage hover:text-orchard-forest text-[10px]"
                        >
                          {isExtracting ? 'Stop' : 'Clear'}
                        </button>
                      </div>
                    )
                  })()}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Facts List */}
        <div className="flex-1">
          <button
            onClick={() => setFactsExpanded(!factsExpanded)}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-orchard-text-muted hover:bg-orchard-moss/10"
          >
            {factsExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            <span>FACTS ({facts.length})</span>
          </button>

          {factsExpanded && (
            <div className="px-2 pb-3">
              {/* Selection controls */}
              <div className="flex items-center justify-between mb-2 px-1">
                <label className="flex items-center gap-1.5 text-xs text-orchard-text-muted cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectMode}
                    onChange={(e) => {
                      setSelectMode(e.target.checked)
                      if (!e.target.checked) deselectAllFacts()
                    }}
                    className="h-3 w-3 rounded border-orchard-sage"
                  />
                  <span>Select</span>
                </label>

                {selectMode && selectedFactIds.size > 0 && (
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-orchard-sage">{selectedFactIds.size} selected</span>
                    <button
                      onClick={handleBatchGetCitations}
                      disabled={batchActionLoading}
                      className="p-1 rounded hover:bg-orchard-moss/20 text-orchard-sage hover:text-orchard-forest disabled:opacity-50"
                      title="Get citations for selected"
                    >
                      <BookOpen className="h-3 w-3" />
                    </button>
                    <div className="relative">
                      <button
                        onClick={() => setShowBatchAssign(!showBatchAssign)}
                        disabled={batchActionLoading}
                        className="p-1 rounded hover:bg-orchard-moss/20 text-orchard-sage hover:text-orchard-forest disabled:opacity-50"
                        title="Assign to section"
                      >
                        <FolderPlus className="h-3 w-3" />
                      </button>
                      {showBatchAssign && sections.length > 0 && (
                        <div className="absolute right-0 top-full mt-1 w-40 rounded-md shadow-lg bg-white border border-orchard-sage/20 z-20">
                          <div className="py-1 max-h-32 overflow-y-auto">
                            {sections.map((section) => (
                              <button
                                key={section.id}
                                onClick={() => handleBatchAssignSection(section.id)}
                                className="w-full px-3 py-1.5 text-left text-xs hover:bg-orchard-cream truncate"
                              >
                                {section.displayName}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                    <button
                      onClick={handleBatchDelete}
                      disabled={batchActionLoading}
                      className="p-1 rounded hover:bg-red-50 text-orchard-sage hover:text-red-600 disabled:opacity-50"
                      title="Delete selected"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                )}

                {selectMode && (
                  <button
                    onClick={selectedFactIds.size === facts.length ? deselectAllFacts : selectAllFacts}
                    className="text-[10px] text-orchard-sage hover:text-orchard-forest"
                  >
                    {selectedFactIds.size === facts.length ? 'Deselect all' : 'Select all'}
                  </button>
                )}
              </div>

              {/* Facts list */}
              {factsLoading ? (
                <div className="flex justify-center py-4">
                  <Loader className="h-4 w-4 animate-spin text-orchard-sage" />
                </div>
              ) : facts.length === 0 ? (
                <p className="text-xs text-orchard-text-muted text-center py-4">
                  No facts yet. Extract a section or add one manually.
                </p>
              ) : (
                <div className="space-y-0 max-h-96 overflow-y-auto">
                  {facts.map((fact) => (
                    <FactCard
                      key={fact.id}
                      fact={fact}
                      sections={sections}
                      selectable={selectMode}
                      selected={selectedFactIds.has(fact.id)}
                      onSelect={toggleFactSelection}
                      onGetCitations={handleGetCitations}
                      citationsLoading={citationLoadingFactIds.has(fact.id)}
                      onRetry={handleRetryFact}
                      retryLoading={retryingFactIds.has(fact.id)}
                      onUpdate={handleFactUpdate}
                      onDelete={handleFactDelete}
                      onAssignSections={handleFactAssignSections}
                    />
                  ))}
                </div>
              )}

              {/* Add custom fact */}
              {showAddFact ? (
                <div className="mt-2 space-y-2">
                  <textarea
                    value={newFactText}
                    onChange={(e) => setNewFactText(e.target.value)}
                    placeholder="Enter fact statement..."
                    className="w-full text-xs rounded border border-orchard-sage/30 p-2 focus:border-orchard-forest focus:outline-none focus:ring-1 focus:ring-orchard-forest resize-none"
                    rows={3}
                    disabled={isAddingFact}
                  />
                  <div className="flex justify-end gap-1">
                    <button
                      onClick={() => {
                        setShowAddFact(false)
                        setNewFactText('')
                      }}
                      disabled={isAddingFact}
                      className="px-2 py-1 text-xs rounded hover:bg-gray-100 text-gray-500"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleAddCustomFact}
                      disabled={isAddingFact || !newFactText.trim()}
                      className="px-2 py-1 text-xs rounded bg-orchard-forest text-white hover:bg-orchard-forest/90 disabled:opacity-50"
                    >
                      {isAddingFact ? 'Adding...' : 'Add'}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setShowAddFact(true)}
                  className="w-full mt-2 flex items-center justify-center gap-1.5 px-2 py-1.5 text-xs text-orchard-sage hover:text-orchard-forest hover:bg-orchard-moss/10 rounded border border-dashed border-orchard-sage/30 transition-colors"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add Custom Fact</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
