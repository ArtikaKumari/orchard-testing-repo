'use client'

import { CheckCircle, AlertCircle, Clock, Loader } from '@/components/ui/Icons'
import { cn } from '@/lib/utils'

interface RagOrchMetadata {
  stage?: string
  progress?: number
  message?: string
}

interface LOIExtractionMetadata {
  status?: 'extracting' | 'complete' | 'failed' | string
  skipped?: boolean
  reason?: string
}

interface ProcessingStatusProps {
  status: string
  className?: string
  ragorch?: RagOrchMetadata
  loiExtraction?: LOIExtractionMetadata
}

const STATUS_CONFIG: Record<string, {
  label: string
  icon: React.ComponentType<{ className?: string }>
  colorClass: string
  animate?: boolean
}> = {
  uploaded: {
    label: 'Queued',
    icon: Clock,
    colorClass: 'text-gray-500 bg-gray-100',
  },
  processing: {
    label: 'Processing',
    icon: Loader,
    colorClass: 'text-amber-600 bg-amber-100',
    animate: true,
  },
  'ragorch-queued': {
    label: 'Queued',
    icon: Clock,
    colorClass: 'text-gray-500 bg-gray-100',
  },
  'ragorch-processing': {
    label: 'Processing',
    icon: Loader,
    colorClass: 'text-amber-600 bg-amber-100',
    animate: true,
  },
  'ragorch-complete': {
    label: 'Ready',
    icon: CheckCircle,
    colorClass: 'text-green-600 bg-green-100',
  },
  'ragorch-failed': {
    label: 'Failed',
    icon: AlertCircle,
    colorClass: 'text-red-600 bg-red-100',
  },
  error: {
    label: 'Failed',
    icon: AlertCircle,
    colorClass: 'text-red-600 bg-red-100',
  },
}

// Map RAGorch stage names to friendly labels
const STAGE_LABELS: Record<string, string> = {
  parsing: 'Parsing PDF',
  classifying: 'Classifying',
  extracting: 'Extracting text',
  ocr: 'Running OCR',
  transcribing: 'Transcribing',
  chunking: 'Chunking',
  embedding: 'Embedding',
  complete: 'Complete',
}

export function ProcessingStatus({ status, className, ragorch, loiExtraction }: ProcessingStatusProps) {
  // LOI extraction in progress overrides the "Ready" status
  if (status === 'ragorch-complete' && loiExtraction?.status === 'extracting') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
          'text-blue-600 bg-blue-100',
          className
        )}
        title="Extracting matter details from LOI"
      >
        <Loader className="h-3.5 w-3.5 animate-spin" />
        <span>Extracting LOI</span>
      </span>
    )
  }

  const config = STATUS_CONFIG[status] || STATUS_CONFIG.uploaded
  const Icon = config.icon

  // For ragorch-processing, show stage-specific label if available
  let label = config.label
  if (status === 'ragorch-processing' && ragorch?.stage) {
    label = STAGE_LABELS[ragorch.stage] || ragorch.stage
    if (ragorch.progress !== undefined && ragorch.progress > 0) {
      label = `${label} ${ragorch.progress}%`
    }
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
        config.colorClass,
        className
      )}
      title={ragorch?.message}
    >
      <Icon className={cn('h-3.5 w-3.5', config.animate && 'animate-spin')} />
      <span>{label}</span>
    </span>
  )
}
