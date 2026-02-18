'use client'

import { cn } from '@/lib/utils'
import { AgentStatus as Status } from '@/lib/useAgentChat'
import { Loader, Search, Brain, XCircle } from '@/components/ui/Icons'

interface AgentStatusProps {
  status: Status
  message: string | null
  onStop?: () => void
}

const statusConfig: Record<
  Status,
  { icon: React.ComponentType<{ className?: string }>; label: string; color: string }
> = {
  idle: { icon: Loader, label: 'Ready', color: 'text-orchard-sage' },
  starting: { icon: Loader, label: 'Starting', color: 'text-orchard-sage' },
  thinking: { icon: Brain, label: 'Thinking', color: 'text-orchard-gold' },
  tool_running: { icon: Search, label: 'Searching', color: 'text-orchard-moss' },
  streaming: { icon: Loader, label: 'Generating', color: 'text-orchard-forest' },
  citing: { icon: Search, label: 'Finding citations', color: 'text-orchard-moss' },
  error: { icon: XCircle, label: 'Error', color: 'text-red-500' },
}

export function AgentStatus({ status, message, onStop }: AgentStatusProps) {
  const config = statusConfig[status]
  const Icon = config.icon

  return (
    <div className="flex items-center justify-between gap-2 border-b border-orchard bg-orchard-parchment px-4 py-2">
      <div className="flex items-center gap-2">
        <Icon
          className={cn('h-4 w-4', config.color, {
            'animate-spin': status === 'starting' || status === 'streaming',
            'animate-pulse': status === 'thinking' || status === 'tool_running' || status === 'citing',
          })}
        />
        <span className="text-sm font-medium text-orchard-text">
          {message || config.label}
        </span>
      </div>
      
      {status !== 'idle' && status !== 'error' && onStop && (
        <button
          onClick={onStop}
          className="rounded px-2 py-1 text-xs text-orchard-text-muted hover:bg-orchard-cream hover:text-orchard-text"
        >
          Stop
        </button>
      )}
    </div>
  )
}

