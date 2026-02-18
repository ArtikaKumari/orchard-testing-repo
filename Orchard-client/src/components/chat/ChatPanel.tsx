'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useOrchard } from '@/context/OrchardContext'
import { useAgentChat, type ChatMessage as StoredChatMessage } from '@/lib/useAgentChat'
import { MessageList } from './MessageList'
import { ChatInput } from './ChatInput'
import { DocumentSelector } from '@/components/sidebar/DocumentSelector'
import { Leaf, ChevronRight } from '@/components/ui/Icons'
import {
  agentAPI,
  chatAPI,
  factsAPI,
  reportsAPI,
  taskDefinitionsAPI,
  ChatThread,
  RetrievedResource,
  Fact,
  ReportSection,
  TaskDefinition,
} from '@/lib/api'
import { FactsPanel } from '@/components/facts/FactsPanel'
import {
  groupFactsByMessageId,
  mapRecordToStoredChatMessage,
  mapRecordsToStoredChatMessages,
  touchThreadAndSort,
} from './chatPanelUtils'

export function ChatPanel({ mode = 'facts' }: { mode?: 'facts' | 'sheldon' }) {
  const {
    selectedMatter,
    selectedDocumentIds,
    getSelectedPageRanges,
    selectedModel,
    setActiveTab,
    activeTab,
  } = useOrchard()
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [input, setInput] = useState('')
  const pendingTaskPromptRef = useRef<string | null>(null)
  const [threads, setThreads] = useState<ChatThread[]>([])
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null)
  const [isLoadingThreads, setIsLoadingThreads] = useState(false)
  const [sheldonTasks, setSheldonTasks] = useState<TaskDefinition[]>([])
  const [isLoadingSheldonTasks, setIsLoadingSheldonTasks] = useState(false)
  const [useReasoning, setUseReasoning] = useState(false)
  const messagesRef = useRef<StoredChatMessage[]>([])
  
  // Facts state - keyed by message ID
  const [factsByMessageId, setFactsByMessageId] = useState<Map<string, Fact[]>>(new Map())
  
  // Report sections for section assignment dropdown
  const [sections, setSections] = useState<ReportSection[]>([])

  // Use agent chat - requires matterId
  const matterId = selectedMatter?.id || ''

  // Track current thread ID in a ref for use in callbacks
  const currentThreadIdRef = useRef<string | null>(null)

  // Map client message IDs to database message IDs
  const messageIdMapRef = useRef<Map<string, string>>(new Map())
  
  // Store the pending assistant message ID from DB (used to map when prose completes)
  const pendingAssistantDbIdRef = useRef<string | null>(null)

  // Ref for citation callback (to handle circular dependency with useAgentChat)
  const citationCallbackRef = useRef<((messageId: string, prose: string, resources: RetrievedResource[]) => void)>(
    async () => {
      console.warn('[ChatPanel] Citation callback called before initialization')
    }
  )
  const citationAbortControllerRef = useRef<AbortController | null>(null)

  // Callback when prose is complete - agent handles DB persistence,
  // we just need to map the client ID to the DB ID
  const handleProseComplete = useCallback(async (messageId: string, prose: string) => {
    const threadId = currentThreadIdRef.current
    if (!threadId) {
      console.warn('[ChatPanel] Prose complete but no thread ID')
      return
    }
    
    // Map the client-side ID to the DB ID
    const dbId = pendingAssistantDbIdRef.current
    if (dbId) {
      messageIdMapRef.current.set(messageId, dbId)
      pendingAssistantDbIdRef.current = null  // Clear the pending ID
      console.log('[ChatPanel] Mapped client ID to DB ID:', { messageId, dbId })
    }
    
    // Note: Agent now persists prose directly to DB via OrchardClient
    console.log('[ChatPanel] Prose complete (agent handles persistence):', {
      threadId,
      messageId,
      proseLength: prose.length,
    })
  }, [])

  // Compute page ranges from selected sub-documents
  const pageRanges = getSelectedPageRanges()
  const pageRangesForAgent = pageRanges.length > 0 ? pageRanges : undefined

  const {
    messages,
    status,
    statusMessage,
    error,
    sendMessage,
    retryMessage,
    setCitationsForMessage,
    setSheldonCitationsForMessage,
    addCitationStep,
    setCitationStatus,
    getRetrievedResources,
    loadMessages,
  } = useAgentChat({
    matterId,
    model: selectedModel,
    mode,
    documentIds: selectedDocumentIds.size > 0 ? Array.from(selectedDocumentIds) : undefined,
    pageRanges: pageRangesForAgent,  // Sub-document filtering
    onError: (err) => console.error('Agent chat error:', err),
    onProseComplete: handleProseComplete,
    onCitationsNeeded: (messageId, prose, resources, autoCite) => {
      // Sheldon mode handles citations inline — skip separate retrieval
      if (mode === 'sheldon') return
      // Only auto-cite for tasks, not regular queries
      if (autoCite) {
        citationCallbackRef.current(messageId, prose, resources)
      } else {
        console.log('[ChatPanel] Skipping auto-cite for regular query - user can click Retrieve Citations')
      }
    },
  })

  const refreshMessageFromServer = useCallback(async (threadId: string, messageId: string) => {
    try {
      const records = await chatAPI.getMessages(threadId)
      const record = records.find((msg) => msg.id === messageId)
      if (!record) return
      const patched = mapRecordToStoredChatMessage(record)
      loadMessages(
        messagesRef.current.map((msg) => (msg.id === messageId ? { ...msg, ...patched } : msg))
      )
    } catch (err) {
      console.error('[ChatPanel] Failed to refresh message from server:', err)
    }
  }, [loadMessages])

  const isLoading = status !== 'idle' && status !== 'error'
  const hasDocuments = selectedDocumentIds.size > 0

  // Set up citation callback with proper cleanup
  useEffect(() => {
    let mounted = true

    citationCallbackRef.current = async (messageId: string, prose: string, resources: RetrievedResource[]) => {
      const threadId = currentThreadIdRef.current
      
      try {
        // Cancel any in-flight citation request
        citationAbortControllerRef.current?.abort()
        citationAbortControllerRef.current = new AbortController()

        // Start citation tracking
        setCitationStatus(messageId, 'running')

        await agentAPI.retrieveCitations(
          prose, 
          resources, 
          async (event) => {
            if (!mounted) return

            // Track status updates as steps
            if (event.event === 'status' && event.message) {
              addCitationStep(messageId, event.message)
            } else if (event.event === 'done') {
              if (mode === 'sheldon') {
                const paragraphs = event.sheldon_paragraphs || []
                setSheldonCitationsForMessage(messageId, paragraphs)
                if (threadId) {
                  await refreshMessageFromServer(threadId, messageId)
                }
                return
              }

              if (!event.citations) return
              console.log('[ChatPanel] Citations retrieved:', { 
                messageId, 
                count: event.citations.length,
                sentenceIndices: event.citations.map(c => c.sentence_index),
                withRefs: event.citations.filter(c => c.refs && c.refs.length > 0).length,
              })
              setCitationsForMessage(messageId, event.citations)
              if (threadId) {
                await refreshMessageFromServer(threadId, messageId)
              }
              
              // Create fact records from citations (Phase 2 wiring)
              // Skip fact creation in Sheldon mode
              if ((mode as string) !== 'sheldon' && event.citations && event.citations.length > 0 && threadId && selectedMatter) {
                // Use the database message ID (mapped from client ID) so facts persist correctly
                const dbMessageId = messageIdMapRef.current.get(messageId) || messageId
                console.log('[ChatPanel] Creating facts from citations:', { 
                  count: event.citations.length,
                  clientMessageId: messageId,
                  dbMessageId,
                })
                for (const citation of event.citations) {
                  try {
                    await factsAPI.create({
                      messageId: dbMessageId,
                      threadId,
                      matterId: selectedMatter.id,
                      sentenceId: `s${citation.sentence_index}`,
                      originalText: citation.sentence_text,
                      citations: citation.refs || [],
                    })
                  } catch (err) {
                    console.error('[ChatPanel] Failed to create fact:', err)
                  }
                }
                console.log('[ChatPanel] Created facts from citations:', event.citations.length)
              }
            } else if (event.event === 'error') {
              console.error('[ChatPanel] Citation retrieval error:', event.error)
              setCitationStatus(messageId, 'error')
              // Reset status so user knows something failed
              if (mode === 'sheldon') {
                setSheldonCitationsForMessage(messageId, [])
              } else {
                setCitationsForMessage(messageId, [])
              }
            }
          },
          {
            signal: citationAbortControllerRef.current.signal,
            granularity: mode === 'sheldon' ? 'paragraph' : 'sentence',
            mode: mode === 'sheldon' ? 'sheldon' : 'simple',
            threadId: threadId || undefined,
            messageId,
          }
        )
      } catch (err) {
        if (err instanceof Error && err.name !== 'AbortError') {
          console.error('[ChatPanel] Citation retrieval failed:', err)
          if (mounted) {
            setCitationStatus(messageId, 'error')
            if (mode === 'sheldon') {
              setSheldonCitationsForMessage(messageId, [])
            } else {
              setCitationsForMessage(messageId, [])
            }
          }
        }
      } finally {
        citationAbortControllerRef.current = null
      }
    }

    return () => {
      mounted = false
      citationAbortControllerRef.current?.abort()
    }
  }, [
    setCitationsForMessage,
    setSheldonCitationsForMessage,
    addCitationStep,
    setCitationStatus,
    selectedMatter,
    mode,
    refreshMessageFromServer,
  ])

  useEffect(() => {
    messagesRef.current = messages
  }, [messages])

  // Load Sheldon tasks when in Sheldon mode
  useEffect(() => {
    if (mode !== 'sheldon' || activeTab !== 'sheldon') {
      setSheldonTasks([])
      setIsLoadingSheldonTasks(false)
      return
    }

    let isMounted = true
    const loadTasks = async () => {
      setIsLoadingSheldonTasks(true)
      try {
        const taskList = await taskDefinitionsAPI.list('sheldon')
        if (!isMounted) return
        const sorted = [...taskList].sort((a, b) => a.displayName.localeCompare(b.displayName))
        setSheldonTasks(sorted)
      } catch (err) {
        console.error('[ChatPanel] Failed to load Sheldon tasks:', err)
        if (isMounted) {
          setSheldonTasks([])
        }
      } finally {
        if (isMounted) {
          setIsLoadingSheldonTasks(false)
        }
      }
    }

    loadTasks()
    return () => {
      isMounted = false
    }
  }, [mode, activeTab])

  // Keep thread ID ref in sync for use in callbacks
  useEffect(() => {
    currentThreadIdRef.current = selectedThreadId
  }, [selectedThreadId])

  // Load conversation threads for the selected matter
  useEffect(() => {
    if (!selectedMatter) {
      setThreads([])
      setSelectedThreadId(null)
      return
    }
    const loadThreads = async () => {
      setIsLoadingThreads(true)
      try {
        // Filter threads by current mode (tab)
        const list = await chatAPI.listThreads(selectedMatter.id, activeTab as 'facts' | 'sheldon')
        setThreads(list)
        setSelectedThreadId(list[0]?.id || null)
      } catch (err) {
        console.error('Failed to load chat threads:', err)
      } finally {
        setIsLoadingThreads(false)
      }
    }
    loadThreads()
  }, [selectedMatter, activeTab]) // Reload when tab changes

  // Load report sections when matter changes (for fact assignment)
  useEffect(() => {
    if (!selectedMatter) {
      setSections([])
      return
    }
    const loadSections = async () => {
      try {
        const reports = await reportsAPI.listByMatter(selectedMatter.id)
        if (reports.length > 0) {
          const reportWithSections = await reportsAPI.get(reports[0].id)
          setSections(reportWithSections.sections || [])
        }
      } catch (err) {
        console.error('[ChatPanel] Failed to load report sections:', err)
      }
    }
    loadSections()
  }, [selectedMatter])

  // Load messages when thread changes
  useEffect(() => {
    if (!selectedThreadId) {
      loadMessages([])
      setFactsByMessageId(new Map())
      return
    }
    const loadThreadMessages = async () => {
      try {
        const records = await chatAPI.getMessages(selectedThreadId)
        const mapped = mapRecordsToStoredChatMessages(records)
        loadMessages(mapped)
        
        // Load facts for this thread
        try {
          const facts = await factsAPI.listByThread(selectedThreadId)
          setFactsByMessageId(groupFactsByMessageId(facts))
          console.log('[ChatPanel] Loaded facts for thread:', { threadId: selectedThreadId, factCount: facts.length })
        } catch (err) {
          console.error('[ChatPanel] Failed to load facts:', err)
        }
        
        // Trigger citation retrieval for messages that have
        // retrieved_resources but no simpleCitations (incomplete due to page refresh)
        for (const msg of mapped) {
          const retrievedResources = msg.retrievedResources
          if (
            msg.role === 'assistant' &&
            msg.content &&
            retrievedResources &&
            retrievedResources.length > 0 &&
            !msg.simpleCitations?.length &&
            !msg.sheldonParagraphs?.length &&
            !msg.citedBlocks?.length
          ) {
            console.log('[ChatPanel] Triggering citation retrieval for loaded message:', msg.id)
            citationCallbackRef.current(msg.id, msg.content, retrievedResources)
          }
        }
      } catch (err) {
        console.error('Failed to load chat messages:', err)
      }
    }
    loadThreadMessages()
  }, [selectedThreadId, loadMessages])

  // Handle redo citations for a message
  const handleRedoCitations = useCallback(async (messageId: string) => {
    const message = messagesRef.current.find(m => m.id === messageId)
    if (!message || !message.content) {
      console.warn('[ChatPanel] Cannot redo citations - message not found or has no content')
      return
    }

    const resources = getRetrievedResources(messageId)
    if (!resources || resources.length === 0) {
      console.warn('[ChatPanel] Cannot redo citations - no retrieved resources found')
      return
    }

    console.log('[ChatPanel] Redoing citations for message:', { messageId, resourcesCount: resources.length })

    // Clear existing citations
    setCitationsForMessage(messageId, [])

    // Re-trigger citation retrieval
    citationCallbackRef.current(messageId, message.content, resources)
  }, [getRetrievedResources, setCitationsForMessage])

  // Handle form submission
  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault()
      if (!input.trim() || isLoading || !hasDocuments) return
      
      const content = input.trim()
      setInput('')
      
      // Determine if this is the first message in the thread
      // (new thread being created OR existing thread with no messages)
      const isFirstMessage = !selectedThreadId || messages.length === 0
      
      let threadId = selectedThreadId
      if (!threadId && selectedMatter) {
        const newThread = await chatAPI.createThread(
          selectedMatter.id, 
          content.slice(0, 60),
          mode // Pass current mode when creating thread
        )
        threadId = newThread.id
        setSelectedThreadId(threadId)
        currentThreadIdRef.current = threadId  // Update ref immediately for callbacks
        setThreads((prev) => [newThread, ...prev])
      } else if (isFirstMessage && threadId) {
        // Thread was pre-created (via "New chat" button) but this is the first actual message
        // Rename the thread to match the first user message content
        const newTitle = content.slice(0, 60)
        try {
          await chatAPI.renameThread(threadId, newTitle)
          setThreads((prev) =>
            prev.map((t) => t.id === threadId ? { ...t, title: newTitle } : t)
          )
        } catch (err) {
          console.error('[ChatPanel] Failed to rename thread:', err)
        }
      }

      // Only send task prompt on first message of thread
      // This ensures system prompt is built once, not on every message
      const taskPrompt = isFirstMessage ? pendingTaskPromptRef.current : null
      pendingTaskPromptRef.current = null

      // SERVER-AUTHORITATIVE PERSISTENCE:
      // 1. Persist user message immediately
      // 2. Create assistant placeholder message (empty content)
      // 3. Pass IDs to agent so it persists directly to DB
      let assistantMessageId: string | undefined
      if (threadId) {
        // Save user message
        await chatAPI.addMessage(threadId, 'user', content, {
          taskType: 'default',
        })
        
        // Create assistant placeholder (agent will fill it in)
        const placeholderMessage = await chatAPI.addMessage(threadId, 'assistant', '', {
          status: 'pending',
        })
        assistantMessageId = placeholderMessage.id
        
        // Store the DB ID - we'll map it to the client ID when prose completes
        pendingAssistantDbIdRef.current = assistantMessageId
        console.log('[ChatPanel] Created placeholder message:', { threadId, assistantMessageId })
        
        setThreads((prev) => touchThreadAndSort(prev, threadId))
      }

      // Send to agent with thread/message IDs for server-side persistence
      await sendMessage(content, {
        taskPrompt: taskPrompt || undefined,
        threadId: threadId || undefined,
        messageId: assistantMessageId,
        useReasoning,
      })

      // Update thread timestamp
      if (threadId) {
        setThreads((prev) => touchThreadAndSort(prev, threadId))
      }
    },
    [input, isLoading, hasDocuments, sendMessage, selectedThreadId, selectedMatter, messages.length, mode]
  )

  const handleRunTask = useCallback(
    async (task: TaskDefinition) => {
      if (!selectedMatter || isLoading || !hasDocuments) return

      const userPrompt = (task.defaultUserPrompt || '').trim()
      const taskPrompt = (task.promptTemplate || '').trim()
      if (!userPrompt || !taskPrompt) {
        console.warn('[ChatPanel] Task missing prompts:', { taskCode: task.code })
        return
      }

      setInput('')

      const isFirstMessage = !selectedThreadId || messages.length === 0

      let threadId = selectedThreadId
      if (!threadId) {
        const newThread = await chatAPI.createThread(
          selectedMatter.id,
          userPrompt.slice(0, 60),
          mode
        )
        threadId = newThread.id
        setSelectedThreadId(threadId)
        currentThreadIdRef.current = threadId
        setThreads((prev) => [newThread, ...prev])
      } else if (isFirstMessage && threadId) {
        const newTitle = userPrompt.slice(0, 60)
        try {
          await chatAPI.renameThread(threadId, newTitle)
          setThreads((prev) =>
            prev.map((t) => t.id === threadId ? { ...t, title: newTitle } : t)
          )
        } catch (err) {
          console.error('[ChatPanel] Failed to rename thread:', err)
        }
      }

      let assistantMessageId: string | undefined
      if (threadId) {
        await chatAPI.addMessage(threadId, 'user', userPrompt, {
          taskType: task.code,
        })

        const placeholderMessage = await chatAPI.addMessage(threadId, 'assistant', '', {
          status: 'pending',
        })
        assistantMessageId = placeholderMessage.id
        pendingAssistantDbIdRef.current = assistantMessageId

        setThreads((prev) => touchThreadAndSort(prev, threadId))
      }

      await sendMessage(userPrompt, {
        taskPrompt,
        threadId: threadId || undefined,
        messageId: assistantMessageId,
        taskMeta: task.reportSectionCode
          ? { reportSectionCode: task.reportSectionCode, displayName: task.displayName }
          : undefined,
        taskSettings: task.settings?.searchQueries
          ? { searchQueries: task.settings.searchQueries as string[], maxPages: task.settings.maxPages as number | undefined }
          : undefined,
        useReasoning,
      })
    },
    [
      selectedMatter,
      isLoading,
      hasDocuments,
      selectedThreadId,
      messages.length,
      mode,
      sendMessage,
    ]
  )

  // Handle input change
  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value)
  }, [])

  const handleThreadSelect = useCallback((threadId: string) => {
    setSelectedThreadId(threadId)
    // Auto-switch mode based on thread type
    const thread = threads.find(t => t.id === threadId)
    if (thread?.mode && thread.mode !== activeTab) {
      // Only switch if it's one of the chat modes
      if (thread.mode === 'facts' || thread.mode === 'sheldon') {
        setActiveTab(thread.mode)
      }
    }
  }, [threads, activeTab, setActiveTab])

  const handleNewThread = useCallback(async () => {
    if (!selectedMatter) return
    // Create thread with current active mode
    const thread = await chatAPI.createThread(
      selectedMatter.id, 
      'New chat',
      activeTab as 'facts' | 'sheldon'
    )
    setThreads((prev) => [thread, ...prev])
    setSelectedThreadId(thread.id)
    loadMessages([])
  }, [selectedMatter, loadMessages, activeTab])

  const handleThreadRename = useCallback(async (threadId: string, newTitle: string) => {
    const updated = await chatAPI.renameThread(threadId, newTitle)
    setThreads((prev) =>
      prev.map((thread) =>
        thread.id === threadId ? { ...thread, title: updated.title, updatedAt: updated.updatedAt } : thread
      )
    )
  }, [])

  const handleThreadDelete = useCallback(async (threadId: string) => {
    await chatAPI.deleteThread(threadId)
    setThreads((prev) => prev.filter((thread) => thread.id !== threadId))
    // If the deleted thread was selected, clear selection or select another
    if (selectedThreadId === threadId) {
      setSelectedThreadId(() => {
        const remaining = threads.filter((t) => t.id !== threadId)
        return remaining.length > 0 ? remaining[0].id : null
      })
      loadMessages([])
    }
  }, [selectedThreadId, threads, loadMessages])

  // Show welcome state when no matter selected
  if (!selectedMatter) {
    return (
      <div className="flex h-full flex-col items-center justify-center bg-gradient-orchard p-8">
        <div className="text-center max-w-md">
          <div className="mb-6 inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-orchard-forest text-white shadow-orchard">
            <Leaf className="h-8 w-8" />
          </div>
          <h2 className="heading-serif text-2xl mb-3">Welcome to Orchard AI</h2>
          <p className="text-orchard-text-muted">
            Select an organisation and matter from the header to begin analysing documents.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full">
      {/* Document selector sidebar */}
      {sidebarOpen ? (
        <div className="flex-shrink-0 w-56 transition-all duration-200">
          <DocumentSelector
            threads={threads}
            selectedThreadId={selectedThreadId}
            onThreadSelect={handleThreadSelect}
            onNewThread={handleNewThread}
            onThreadRename={handleThreadRename}
            onThreadDelete={handleThreadDelete}
            threadsLoading={isLoadingThreads}
            sheldonTasks={sheldonTasks}
            onRunTask={handleRunTask}
            tasksLoading={isLoadingSheldonTasks}
            isCollapsed={!sidebarOpen}
            onToggleCollapse={() => setSidebarOpen(false)}
          />
        </div>
      ) : (
        <div className="flex-shrink-0 border-r border-orchard bg-orchard-cream/50">
          <button
            onClick={() => setSidebarOpen(true)}
            className="w-full flex items-center justify-center p-2 text-orchard-sage hover:text-orchard-forest hover:bg-orchard-moss/10 transition-colors"
            title="Show Documents"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Facts panel (only in facts mode) - positioned on left */}
      {mode === 'facts' && selectedMatter && (
        <FactsPanel
          threadId={selectedThreadId}
          matterId={selectedMatter.id}
          sections={sections}
          onFactsChanged={() => {
            // Reload facts when they change
            if (selectedThreadId) {
              factsAPI.listByThread(selectedThreadId).then((factList) => {
                setFactsByMessageId(groupFactsByMessageId(factList))
              })
            }
          }}
          onEnsureThread={async () => {
            // Create a thread if one doesn't exist (needed for extraction)
            if (selectedThreadId) return selectedThreadId
            const thread = await chatAPI.createThread(
              selectedMatter.id,
              'Fact Extraction',
              'facts'
            )
            setThreads((prev) => [thread, ...prev])
            setSelectedThreadId(thread.id)
            loadMessages([])
            return thread.id
          }}
        />
      )}

      {/* Main chat area */}
      <div className="flex flex-1 flex-col bg-gradient-orchard">
        {/* Messages area */}
        <div className="flex-1 overflow-hidden">
          <MessageList
            messages={messages.map(msg => ({
              ...msg,
              facts: factsByMessageId.get(msg.id),
            }))}
            isLoading={isLoading}
            error={error}
            mode={mode}
            matterId={selectedMatter?.id}
            onRetry={() => {}}
            onRetryMessage={retryMessage}
            onRerunCitations={handleRedoCitations}
          />
        </div>

        {/* Input area */}
        <div className="flex-shrink-0 border-t border-orchard p-4">
          {mode === 'sheldon' && (
            <div className="flex items-center gap-2 mb-3">
              <label className="flex items-center gap-2 text-xs text-orchard-text-muted cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={useReasoning}
                  onChange={(e) => setUseReasoning(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-orchard text-orchard-forest focus:ring-orchard-forest/20 cursor-pointer"
                />
                Extended thinking
              </label>
            </div>
          )}
          <ChatInput
            value={input}
            onChange={handleInputChange}
            onSubmit={handleSubmit}
            isLoading={isLoading}
            disabled={!hasDocuments}
            placeholder={
              !hasDocuments
                ? 'Select documents from the sidebar...'
                : `Ask about ${selectedMatter.title}...`
            }
            formProps={{ 'data-chat-form': true }}
          />
          <p className="mt-2 text-xs text-orchard-text-muted text-center">
            {statusMessage ? (
              <span className="text-orchard-forest">{statusMessage}</span>
            ) : selectedDocumentIds.size > 0 ? (
              <>
                {selectedDocumentIds.size} document{selectedDocumentIds.size !== 1 ? 's' : ''} selected
              </>
            ) : null}
          </p>
        </div>
      </div>

    </div>
  )
}
