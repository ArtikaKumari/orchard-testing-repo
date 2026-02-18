'use client'

import { useState, useCallback, useRef } from 'react'
import {
  agentAPI,
  AgentEvent,
  AgentCitation,
  ChatMessage as ApiChatMessage,
  SimpleCitation,
  SheldonParagraph,
  CitedBlock,
  RetrievedResource,
  PageRange,
} from './api'

export interface CitationStep {
  message: string
  timestamp: number
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  citations?: AgentCitation[]
  toolCalls?: {
    callId: string
    name: string
    input: Record<string, unknown>
    status: 'running' | 'complete'
    preview?: string
    startTime?: number
    endTime?: number
  }[]
  // Simple citations - populated after citation retrieval
  simpleCitations?: SimpleCitation[]
  // Sheldon Mode structured paragraphs with span IDs (legacy)
  sheldonParagraphs?: SheldonParagraph[]
  // Sheldon Mode native citations - inline cited blocks
  citedBlocks?: CitedBlock[]
  // Retrieved resources from Pass 1 (used for redo citations)
  retrievedResources?: RetrievedResource[]
  // Citation retrieval progress steps (for UI display)
  citationSteps?: CitationStep[]
  citationStatus?: 'idle' | 'running' | 'complete' | 'error'
  searchResults?: {
    total_pages: number
    documents: Array<{ title: string; documentId: string; pages: number[] }>
  }
  reportSectionCode?: string
  taskDisplayName?: string
}

export type AgentStatus =
  | 'idle'
  | 'starting'
  | 'thinking'
  | 'tool_running'
  | 'streaming'
  | 'citing'
  | 'error'

export interface UseAgentChatOptions {
  matterId: string
  model?: string
  mode?: 'sheldon' | 'facts'  // Sheldon uses native citations, facts uses legacy flow
  documentIds?: string[]  // Limit search to specific documents (if omitted, search all in matter)
  pageRanges?: PageRange[]  // Sub-document filtering: only return results from these page ranges
  onError?: (error: Error) => void
  onProseComplete?: (messageId: string, prose: string) => void
  // Citation callbacks
  // autoCite: true for tasks (auto-retrieve), false for regular queries (user clicks button)
  onCitationsNeeded?: (messageId: string, prose: string, resources: RetrievedResource[], autoCite: boolean) => void
  onCitationsComplete?: (messageId: string, citations: SimpleCitation[]) => void
}

export interface SendMessageOptions {
  taskPrompt?: string  // Task-specific system prompt to merge with agent's base prompt
  // Server-authoritative persistence: pass pre-created message IDs
  threadId?: string  // Thread ID for the message to update
  messageId?: string  // Message ID to update with response content
  taskMeta?: { reportSectionCode: string; displayName: string }
  taskSettings?: { searchQueries?: string[]; maxPages?: number }
  useReasoning?: boolean
}

export interface UseAgentChatReturn {
  messages: ChatMessage[]
  status: AgentStatus
  statusMessage: string | null
  error: Error | null
  sendMessage: (content: string, options?: SendMessageOptions) => Promise<void>
  retryMessage: (messageId: string) => Promise<void>
  setCitationsForMessage: (messageId: string, citations: SimpleCitation[]) => void
  setSheldonCitationsForMessage: (messageId: string, paragraphs: SheldonParagraph[]) => void
  addCitationStep: (messageId: string, stepMessage: string) => void
  setCitationStatus: (messageId: string, status: 'idle' | 'running' | 'complete' | 'error') => void
  getRetrievedResources: (messageId: string) => RetrievedResource[] | undefined
  stop: () => void
  clearMessages: () => void
  loadMessages: (messages: ChatMessage[]) => void
}

/**
 * Custom hook for chat with the Orchard Agent via SSE
 */
export function useAgentChat({
  matterId,
  model,
  mode,
  documentIds,  // Selected documents to search (undefined = search all)
  pageRanges,   // Sub-document filtering (undefined = search all pages)
  onError,
  onProseComplete,
  onCitationsNeeded,
  onCitationsComplete,
}: UseAgentChatOptions): UseAgentChatReturn {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [status, setStatus] = useState<AgentStatus>('idle')
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const abortControllerRef = useRef<AbortController | null>(null)
  const isErrorRef = useRef(false)
  // Track whether current message is from a task (for auto-cite decision)
  const isTaskMessageRef = useRef(false)

  const sendMessage = useCallback(
    async (content: string, options?: SendMessageOptions) => {
      if (!matterId || !content.trim()) return

      // Reset error state
      setError(null)
      isErrorRef.current = false
      // Track if this is a task message (for auto-cite decision)
      isTaskMessageRef.current = !!options?.taskPrompt
      setStatus('starting')
      setStatusMessage('Connecting to agent...')

      // Add user message immediately
      const userMessage: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        content,
      }

      // Create placeholder for assistant response
      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: '',
        citations: [],
        toolCalls: [],
        reportSectionCode: options?.taskMeta?.reportSectionCode,
        taskDisplayName: options?.taskMeta?.displayName,
      }

      setMessages((prev) => [...prev, userMessage, assistantMessage])

      // Create abort controller for this request
      abortControllerRef.current = new AbortController()

      try {
        // Build messages array for API
        const apiMessages: ApiChatMessage[] = messages.map((m) => ({
          role: m.role,
          content: m.content,
        }))
        apiMessages.push({ role: 'user', content })

        // Stream the response
        for await (const event of agentAPI.streamChat(
          {
            messages: apiMessages,
            matter_id: matterId,
            model,
            mode,
            task_prompt: options?.taskPrompt,
            document_ids: documentIds,  // Limit search to selected documents
            page_ranges: pageRanges,    // Sub-document filtering
            // Server-authoritative persistence: pass IDs for agent to update DB directly
            thread_id: options?.threadId,
            message_id: options?.messageId,
            task_settings: options?.taskSettings,
            use_reasoning: options?.useReasoning,
          },
          abortControllerRef.current.signal
        )) {
          handleEvent(event, assistantMessage.id)
        }

        setStatus('idle')
        setStatusMessage(null)
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          // User cancelled, don't treat as error
          setStatus('idle')
        } else {
          const error = err instanceof Error ? err : new Error(String(err))
          setError(error)
          setStatus('error')
          setStatusMessage(error.message)
          onError?.(error)
        }
      } finally {
        abortControllerRef.current = null
      }
    },
    [matterId, model, mode, documentIds, pageRanges, messages, onError]
  )

  const handleEvent = useCallback(
    (event: AgentEvent, assistantId: string) => {
      switch (event.event) {
        case 'status':
          // Don't update status if we're already in error state
          if (isErrorRef.current) break
          setStatus(event.status as AgentStatus)
          setStatusMessage(event.message || null)
          break

        case 'token':
          if (isErrorRef.current) break
          setStatus('streaming')
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: m.content + event.token }
                : m
            )
          )
          break

        case 'tool_call':
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    toolCalls: [
                      ...(m.toolCalls || []),
                      {
                        callId: event.call_id,
                        name: event.tool_name,
                        input: event.tool_input,
                        status: 'running' as const,
                        startTime: Date.now(),
                      },
                    ],
                  }
                : m
            )
          )
          break

        case 'tool_result':
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    toolCalls: m.toolCalls?.map((tc) =>
                      tc.callId === event.call_id
                        ? { ...tc, status: 'complete' as const, preview: event.result_preview, endTime: Date.now() }
                        : tc
                    ),
                  }
                : m
            )
          )
          break

        case 'done':
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, citations: event.citations }
                : m
            )
          )
          break

        case 'sheldon_complete': {
          // Native citations from Sheldon mode — no separate citation retrieval needed
          const sheldonEvent = event as any
          const citedBlocks = sheldonEvent.cited_blocks || []
          const sheldonFullText = sheldonEvent.full_text || ''
          const sheldonResources: RetrievedResource[] = sheldonEvent.retrieved_resources || []

          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content: m.content || sheldonFullText,
                    citedBlocks,
                    retrievedResources: sheldonResources,
                    citationStatus: 'complete' as const,
                  }
                : m
            )
          )

          if (onProseComplete && sheldonFullText) {
            onProseComplete(assistantId, sheldonFullText)
          }

          setStatus('idle')
          setStatusMessage(null)
          break
        }

        case 'error':
          isErrorRef.current = true
          setError(new Error(event.error))
          setStatus('error')
          setStatusMessage(event.error)
          break

        case 'prose_complete': {
          if (isErrorRef.current) break
          // Prose generation done
          // Set content from prose_complete event as fallback (in case tokens weren't streamed)
          const prose = event.prose || ''
          // Extract retrieved_resources from the prose_complete event data
          const eventWithResources = event as any
          const resources: RetrievedResource[] = eventWithResources.retrieved_resources || []

          // Notify parent to persist immediately
          if (onProseComplete && prose) {
            onProseComplete(assistantId, prose)
          }

          // Trigger citation retrieval
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content: m.content || prose,
                    retrievedResources: resources,  // Store for redo
                  }
                : m
            )
          )
          // Call callback with autoCite flag: true for tasks, false for regular queries
          const autoCite = isTaskMessageRef.current
          if (onCitationsNeeded && prose) {
            if (autoCite) {
              setStatus('citing')
              setStatusMessage('Retrieving citations...')
            } else {
              setStatus('idle')
              setStatusMessage(null)
            }
            onCitationsNeeded(assistantId, prose, resources, autoCite)
          } else {
            setStatus('idle')
            setStatusMessage(null)
          }
          break
        }

        case 'search_results': {
          const searchEvent = event as any
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantId
                ? { ...msg, searchResults: { total_pages: searchEvent.total_pages, documents: searchEvent.documents } }
                : msg
            )
          )
          break
        }

        default:
          // Ignore unrecognized events
          break
      }
    },
    [onProseComplete, onCitationsNeeded]
  )

  const stop = useCallback(() => {
    abortControllerRef.current?.abort()
    isErrorRef.current = false
    setStatus('idle')
    setStatusMessage(null)
  }, [])

  const clearMessages = useCallback(() => {
    setMessages([])
    setError(null)
    isErrorRef.current = false
    setStatus('idle')
    setStatusMessage(null)
  }, [])

  const loadMessages = useCallback((loaded: ChatMessage[]) => {
    setMessages(loaded)
    setError(null)
    isErrorRef.current = false
    setStatus('idle')
    setStatusMessage(null)
  }, [])

  const retryMessage = useCallback(async (messageId: string) => {
    const message = messages.find(m => m.id === messageId)
    if (!message || message.role !== 'user') return

    // Remove the failed assistant response that follows
    setMessages(prev => {
      const msgIndex = prev.findIndex(m => m.id === messageId)
      // Keep messages up to and including the user message
      return prev.slice(0, msgIndex + 1)
    })

    // Resend the original message
    await sendMessage(message.content)
  }, [messages, sendMessage])

  /**
   * Set citations for a message (called by ChatPanel after citation retrieval)
   */
  const setCitationsForMessage = useCallback((messageId: string, citations: SimpleCitation[]) => {
    setMessages(prev => prev.map(m =>
      m.id === messageId
        ? { ...m, simpleCitations: citations, citationStatus: 'complete' as const }
        : m
    ))
    setStatus('idle')
    setStatusMessage(null)

    // Notify parent
    if (onCitationsComplete) {
      onCitationsComplete(messageId, citations)
    }
  }, [onCitationsComplete])

  const setSheldonCitationsForMessage = useCallback((messageId: string, paragraphs: SheldonParagraph[]) => {
    setMessages(prev => prev.map(m =>
      m.id === messageId
        ? { ...m, sheldonParagraphs: paragraphs, citationStatus: 'complete' as const }
        : m
    ))
    setStatus('idle')
    setStatusMessage(null)
  }, [])

  /**
   * Add a citation retrieval progress step to a message
   */
  const addCitationStep = useCallback((messageId: string, stepMessage: string) => {
    setMessages(prev => prev.map(m =>
      m.id === messageId
        ? {
            ...m,
            citationSteps: [
              ...(m.citationSteps || []),
              { message: stepMessage, timestamp: Date.now() }
            ]
          }
        : m
    ))
  }, [])

  /**
   * Set citation retrieval status for a message
   */
  const setCitationStatus = useCallback((messageId: string, citationStatus: 'idle' | 'running' | 'complete' | 'error') => {
    setMessages(prev => prev.map(m =>
      m.id === messageId
        ? { ...m, citationStatus }
        : m
    ))
  }, [])

  /**
   * Get retrieved resources for a message (used for redo citations)
   */
  const getRetrievedResources = useCallback((messageId: string): RetrievedResource[] | undefined => {
    const message = messages.find(m => m.id === messageId)
    return message?.retrievedResources
  }, [messages])

  return {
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
    stop,
    clearMessages,
    loadMessages,
  }
}
