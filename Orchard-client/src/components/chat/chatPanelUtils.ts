import {
  ChatMessageRecord,
  ChatThread,
  CitedBlock,
  Fact,
  RetrievedResource,
  SheldonParagraph,
  SimpleCitation,
} from '@/lib/api'
import type { ChatMessage as StoredChatMessage } from '@/lib/useAgentChat'

function getMetadataField<T>(metadata: Record<string, unknown> | undefined, key: string): T | undefined {
  if (!metadata) return undefined
  return metadata[key] as T | undefined
}

export function mapRecordToStoredChatMessage(record: ChatMessageRecord): StoredChatMessage {
  const metadata = (record.metadata || {}) as Record<string, unknown>

  return {
    id: record.id,
    role: record.role as 'user' | 'assistant',
    content: record.content,
    citations: getMetadataField<StoredChatMessage['citations']>(metadata, 'citations'),
    toolCalls: getMetadataField<StoredChatMessage['toolCalls']>(metadata, 'toolCalls'),
    simpleCitations: getMetadataField<SimpleCitation[]>(metadata, 'simpleCitations'),
    sheldonParagraphs: getMetadataField<SheldonParagraph[]>(metadata, 'sheldonParagraphs'),
    citedBlocks: getMetadataField<CitedBlock[]>(metadata, 'citedBlocks'),
    retrievedResources: getMetadataField<RetrievedResource[]>(metadata, 'retrieved_resources'),
  }
}

export function mapRecordsToStoredChatMessages(records: ChatMessageRecord[]): StoredChatMessage[] {
  return records
    .filter((record) => record.role !== 'system')
    .map(mapRecordToStoredChatMessage)
}

export function groupFactsByMessageId(facts: Fact[]): Map<string, Fact[]> {
  const grouped = new Map<string, Fact[]>()
  for (const fact of facts) {
    const existing = grouped.get(fact.messageId) || []
    grouped.set(fact.messageId, [...existing, fact])
  }
  return grouped
}

export function touchThreadAndSort(threads: ChatThread[], threadId: string): ChatThread[] {
  const updatedAt = new Date().toISOString()
  const touched = threads.map((thread) =>
    thread.id === threadId ? { ...thread, updatedAt } : thread
  )

  return touched.sort((a, b) => {
    if (!a.updatedAt || !b.updatedAt) return 0
    return b.updatedAt.localeCompare(a.updatedAt)
  })
}
