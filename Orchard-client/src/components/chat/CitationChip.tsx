'use client'

import { useOrchard } from '@/context/OrchardContext'
import { ExternalLink, FileText } from '@/components/ui/Icons'
import { cn } from '@/lib/utils'
import { useMemo } from 'react'

interface CitationChipProps {
  /** Document ID (can be partial or full UUID) */
  documentId: string
  /** Page number */
  page: number
  /** Optional span IDs for precise location (can be single or range) */
  spanIds?: string[]
  /** Document title for display */
  title?: string
  /** Visual variant */
  variant?: 'default' | 'small'
  /** Additional CSS classes */
  className?: string
  /** Support strength from verification (strong, moderate, weak, unclear) */
  supportStrength?: string
}

/**
 * Clickable citation chip that navigates to the referenced page in the PDF viewer
 */
export function CitationChip({
  documentId,
  page,
  spanIds = [],
  title,
  variant = 'default',
  className = '',
  supportStrength,
}: CitationChipProps) {
  const { navigateToCitation, setPdfPanelVisible, documents } = useOrchard()
  
  // Get color based on support strength
  const strengthColors = supportStrength ? {
    strong: 'bg-green-100 text-green-800 hover:bg-green-200',
    moderate: 'bg-green-50 text-green-700 hover:bg-green-100',
    weak: 'bg-amber-50 text-amber-700 hover:bg-amber-100',
    unclear: 'bg-gray-100 text-gray-600 hover:bg-gray-200',
  }[supportStrength] || '' : ''

  // Try to resolve partial document ID to full UUID
  const resolvedDocumentId = useMemo(() => {
    // If it looks like a full UUID, use as-is
    if (documentId.length >= 36) return documentId
    
    // Try to find a document that starts with this partial ID
    const match = documents.find((d) => d.id.startsWith(documentId))
    return match?.id || documentId
  }, [documentId, documents])

  const handleClick = () => {
    console.log('[CitationChip] Navigating to citation:', {
      documentId: resolvedDocumentId,
      page,
      spanIds,
    })
    navigateToCitation(resolvedDocumentId, page, spanIds)
    setPdfPanelVisible(true)
  }

  if (variant === 'small') {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={cn(
          'inline-flex items-center gap-0.5',
          'px-1.5 py-0.5',
          'text-[10px] font-medium',
          'rounded-md',
          strengthColors || 'bg-orchard-cream text-orchard-sage hover:bg-orchard-moss/20 hover:text-orchard-forest',
          'transition-colors',
          'cursor-pointer',
          className
        )}
        title={title ? `${title}, page ${page}${supportStrength ? ` (${supportStrength} support)` : ''}` : `Page ${page}`}
      >
        <FileText className="h-2 w-2" />
        <span>p{page}</span>
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={cn(
        'inline-flex items-center gap-1',
        'px-2 py-0.5',
        'text-xs font-medium',
        'rounded-full',
        'bg-orchard-moss/20 text-orchard-forest',
        'hover:bg-orchard-moss/30',
        'transition-colors',
        'cursor-pointer',
        className
      )}
      title={title ? `${title}, page ${page}` : `View page ${page}`}
    >
      <span>Page {page}</span>
      <ExternalLink className="h-2.5 w-2.5 opacity-60" />
    </button>
  )
}
