'use client'

import { useRef, useEffect, useCallback } from 'react'
import { Message, DisplayMessage } from './Message'
import { Leaf } from '@/components/ui/Icons'

interface MessageListProps {
  messages: DisplayMessage[]
  isLoading: boolean
  error?: Error | null
  mode?: 'facts' | 'sheldon'
  matterId?: string
  // Callbacks
  onRetry?: () => void
  onRetryMessage?: (messageId: string) => void
  onRerunCitations?: (messageId: string) => void
}

export function MessageList({
  messages,
  isLoading,
  error,
  mode = 'facts',
  matterId,
  onRetry,
  onRetryMessage,
  onRerunCitations,
}: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const userScrolledUp = useRef(false)

  // Track whether user has scrolled away from the bottom
  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    // "Near bottom" = within 80px of the bottom edge
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    userScrolledUp.current = !atBottom
  }, [])

  // Auto-scroll only when user is at the bottom
  useEffect(() => {
    if (!userScrolledUp.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, isLoading])

  // Empty state
  if (messages.length === 0 && !isLoading) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8">
        <div className="text-center max-w-md">
          <div className="mb-6 inline-flex h-14 w-14 items-center justify-center rounded-xl bg-orchard-moss/20 text-orchard-forest">
            <Leaf className="h-7 w-7" />
          </div>
          <h3 className="heading-serif text-xl mb-3">Orchard is ready to help</h3>
          <p className="text-orchard-text-muted">
            Run a pre-set task, or just ask questions. Select matter documents to include for consideration in the left-hand panel.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div ref={scrollRef} className="h-full overflow-y-auto" onScroll={handleScroll}>
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        {messages.map((message) => (
          <Message
            key={message.id}
            message={message}
            mode={mode}
            matterId={matterId}
            onRetry={onRetryMessage}
            onRerunCitations={onRerunCitations}
          />
        ))}

        {/* Error state */}
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-sm text-red-800 mb-2">
              Something went wrong: {error.message}
            </p>
            {onRetry && (
              <button
                onClick={onRetry}
                className="text-sm font-medium text-red-700 hover:text-red-800 underline"
              >
                Try again
              </button>
            )}
          </div>
        )}

        {/* Scroll anchor */}
        <div ref={bottomRef} />
      </div>
    </div>
  )
}
