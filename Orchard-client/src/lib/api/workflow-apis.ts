import { fetchEventSource } from '@microsoft/fetch-event-source'

import { AGENT_URL, api, streamAgentEvents } from './core'
import type {
  AgentChatRequest,
  AgentEvent,
  ChatMessageRecord,
  ChatThread,
  CreateTaskDefinitionPayload,
  FactExtractionEvent,
  FactQuery,
  FactQueryExtractionRequest,
  SectionInfo,
  SheldonParagraph,
  SimpleCitation,
  TaskDefinition,
  UpdateTaskDefinitionPayload,
  RetrievedResource,
} from './types'

export const taskDefinitionsAPI = {
  list: async (mode?: 'facts' | 'sheldon'): Promise<TaskDefinition[]> => {
    const response = await api.get('/task-definitions', { params: { mode } })
    return response.data.taskDefinitions || []
  },
  create: async (payload: CreateTaskDefinitionPayload): Promise<TaskDefinition> => {
    const response = await api.post('/task-definitions', payload)
    return response.data
  },
  update: async (code: string, payload: UpdateTaskDefinitionPayload): Promise<TaskDefinition> => {
    const response = await api.patch(`/task-definitions/${code}`, payload)
    return response.data
  },
}

export const chatAPI = {
  listThreads: async (matterId: string, mode?: 'facts' | 'sheldon'): Promise<ChatThread[]> => {
    const response = await api.get(`/chat/threads`, { params: { matter_id: matterId, mode } })
    return response.data.threads || []
  },
  createThread: async (matterId: string, title?: string, mode?: 'facts' | 'sheldon'): Promise<ChatThread> => {
    const response = await api.post(`/chat/threads`, { matter_id: matterId, title, mode })
    return response.data
  },
  getMessages: async (threadId: string): Promise<ChatMessageRecord[]> => {
    const response = await api.get(`/chat/threads/${threadId}/messages`)
    return response.data.messages || []
  },
  addMessage: async (
    threadId: string,
    role: 'user' | 'assistant' | 'system',
    content: string,
    metadata?: Record<string, unknown>
  ): Promise<ChatMessageRecord> => {
    const response = await api.post(`/chat/threads/${threadId}/messages`, {
      role,
      content,
      metadata,
    })
    return response.data
  },
  updateMessage: async (
    threadId: string,
    messageId: string,
    updates: { verification?: unknown; metadata?: Record<string, unknown> }
  ): Promise<ChatMessageRecord> => {
    const response = await api.patch(`/chat/threads/${threadId}/messages/${messageId}`, updates)
    return response.data
  },
  renameThread: async (threadId: string, title: string): Promise<ChatThread> => {
    const response = await api.patch(`/chat/threads/${threadId}`, { title })
    return response.data
  },
  deleteThread: async (threadId: string): Promise<void> => {
    await api.delete(`/chat/threads/${threadId}`)
  },
}

export const factQueriesAPI = {
  list: async (sectionCode?: string): Promise<FactQuery[]> => {
    const params = sectionCode ? { section: sectionCode } : {}
    const response = await api.get('/fact-queries', { params })
    return response.data.factQueries || []
  },
  get: async (id: string): Promise<FactQuery> => {
    const response = await api.get(`/fact-queries/${id}`)
    return response.data
  },
  listSections: async (): Promise<SectionInfo[]> => {
    const response = await api.get('/fact-queries/sections/list')
    return response.data.sections || []
  },
  create: async (factQuery: Omit<FactQuery, 'id' | 'createdAt' | 'updatedAt'>): Promise<FactQuery> => {
    const response = await api.post('/fact-queries', {
      section_code: factQuery.sectionCode,
      query_code: factQuery.queryCode,
      display_order: factQuery.displayOrder,
      question: factQuery.question,
      search_terms: factQuery.searchTerms,
      prompt_template: factQuery.promptTemplate,
      output_guidance: factQuery.outputGuidance,
    })
    return response.data
  },
  update: async (id: string, updates: Partial<FactQuery>): Promise<FactQuery> => {
    const payload: Record<string, unknown> = {}
    if (updates.sectionCode !== undefined) payload.section_code = updates.sectionCode
    if (updates.queryCode !== undefined) payload.query_code = updates.queryCode
    if (updates.displayOrder !== undefined) payload.display_order = updates.displayOrder
    if (updates.question !== undefined) payload.question = updates.question
    if (updates.searchTerms !== undefined) payload.search_terms = updates.searchTerms
    if (updates.promptTemplate !== undefined) payload.prompt_template = updates.promptTemplate
    if (updates.outputGuidance !== undefined) payload.output_guidance = updates.outputGuidance
    if (updates.active !== undefined) payload.active = updates.active

    const response = await api.patch(`/fact-queries/${id}`, payload)
    return response.data
  },
  delete: async (id: string, hard = false): Promise<void> => {
    await api.delete(`/fact-queries/${id}`, { params: hard ? { hard: 'true' } : {} })
  },
}

export const agentAPI = {
  chat: (_request: AgentChatRequest): EventSource => {
    throw new Error('Use streamChat instead')
  },
  streamChat: async function* (
    request: AgentChatRequest,
    signal?: AbortSignal
  ): AsyncGenerator<AgentEvent> {
    for await (const event of streamAgentEvents<AgentEvent>('/chat', request, signal)) {
      yield event
    }
  },
  getModels: async (): Promise<{ models: { id: string; name: string }[]; default: string }> => {
    const response = await fetch(`${AGENT_URL}/models`)
    return response.json()
  },
  streamFactExtraction: async function* (
    request: FactQueryExtractionRequest,
    signal?: AbortSignal
  ): AsyncGenerator<FactExtractionEvent> {
    for await (const event of streamAgentEvents<FactExtractionEvent>('/extract-facts', request, signal)) {
      yield event
    }
  },
  retrieveCitations: async (
    prose: string,
    retrievedResources: RetrievedResource[],
    onEvent: (event: {
      event: string
      citations?: SimpleCitation[]
      sheldon_paragraphs?: SheldonParagraph[]
      message?: string
      error?: string
    }) => void,
    options?: {
      signal?: AbortSignal
      granularity?: 'sentence' | 'paragraph'
      mode?: 'simple' | 'sheldon' | 'fact'
      threadId?: string
      messageId?: string
    }
  ): Promise<void> => {
    await fetchEventSource(`${AGENT_URL}/citations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prose,
        retrieved_resources: retrievedResources,
        granularity: options?.granularity || 'sentence',
        mode: options?.mode || 'simple',
        thread_id: options?.threadId,
        message_id: options?.messageId,
      }),
      signal: options?.signal,
      onmessage: (msg) => {
        if (msg.data) {
          try {
            const data = JSON.parse(msg.data)
            onEvent({ event: msg.event || 'status', ...data })
          } catch (e) {
            console.error('Failed to parse citation event:', e)
          }
        }
      },
      onerror: (err) => {
        console.error('Citation stream error:', err)
        throw err
      },
    })
  },
}
