import axios from 'axios'

export const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api'
export const AGENT_URL = process.env.NEXT_PUBLIC_AGENT_URL || 'http://localhost:8001'

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 60000,
})

function splitSseBlocks(buffer: string): { blocks: string[]; remainder: string } {
  const normalizedBuffer = buffer.replace(/\r\n/g, '\n')
  const parts = normalizedBuffer.split('\n\n')
  const remainder = parts.pop() || ''
  return { blocks: parts.filter((part) => part.trim()), remainder }
}

function parseSseBlock(eventBlock: string): { eventType: string | null; eventData: string | null } {
  const lines = eventBlock.split('\n')
  let eventType: string | null = null
  let eventData: string | null = null

  for (const line of lines) {
    if (line.startsWith('event: ')) {
      eventType = line.slice(7).trim()
    } else if (line.startsWith('data: ')) {
      eventData = line.slice(6)
    }
  }

  return { eventType, eventData }
}

export async function* streamAgentEvents<TEvent>(
  endpoint: string,
  body: unknown,
  signal?: AbortSignal
): AsyncGenerator<TEvent> {
  const response = await fetch(`${AGENT_URL}${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'text/event-stream',
    },
    body: JSON.stringify(body),
    signal,
  })

  if (!response.ok) {
    throw new Error(`Agent error: ${response.status} ${response.statusText}`)
  }

  const reader = response.body?.getReader()
  if (!reader) {
    throw new Error('No response body')
  }

  const decoder = new TextDecoder()
  let buffer = ''

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const { blocks, remainder } = splitSseBlocks(buffer)
      buffer = remainder

      for (const block of blocks) {
        const { eventType, eventData } = parseSseBlock(block)
        if (!eventData) continue

        try {
          const data = JSON.parse(eventData)
          const event = { event: eventType, ...data } as TEvent
          yield event
        } catch {
          // Ignore parse errors for non-JSON data
        }
      }
    }
  } finally {
    reader.releaseLock()
  }
}

export default api
