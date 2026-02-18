'use client'

import { useState, useEffect, useCallback } from 'react'
import { ReportSection, Fact, reportsAPI } from '@/lib/api'
import { CitationChip } from '@/components/chat/CitationChip'
import { X, Loader, Save, RefreshCw } from '@/components/ui/Icons'
import { cn } from '@/lib/utils'

interface SectionDetailProps {
  reportId: string
  section: ReportSection
  onUpdateProse: (sectionId: string, prose: string) => Promise<void>
  onUnassignFact: (sectionId: string, factId: string) => Promise<void>
  onRefresh: () => Promise<void>
}

export function SectionDetail({
  reportId,
  section,
  onUpdateProse,
  onUnassignFact,
  onRefresh,
}: SectionDetailProps) {
  const [facts, setFacts] = useState<Fact[]>([])
  const [prose, setProse] = useState(section.prose || '')
  const [isLoadingFacts, setIsLoadingFacts] = useState(true)
  const [isSavingProse, setIsSavingProse] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [hasProseChanges, setHasProseChanges] = useState(false)

  // Load facts for this section
  useEffect(() => {
    const loadFacts = async () => {
      setIsLoadingFacts(true)
      try {
        const sectionWithFacts = await reportsAPI.getSection(reportId, section.id)
        setFacts(sectionWithFacts.facts || [])
      } catch (err) {
        console.error('[SectionDetail] Failed to load facts:', err)
      } finally {
        setIsLoadingFacts(false)
      }
    }
    loadFacts()
  }, [reportId, section.id])

  // Reset prose when section changes
  useEffect(() => {
    setProse(section.prose || '')
    setHasProseChanges(false)
  }, [section.prose, section.id])

  const handleProseChange = (value: string) => {
    setProse(value)
    setHasProseChanges(value !== (section.prose || ''))
  }

  const handleSaveProse = async () => {
    setIsSavingProse(true)
    try {
      await onUpdateProse(section.id, prose)
      setHasProseChanges(false)
    } catch (err) {
      console.error('[SectionDetail] Failed to save prose:', err)
    } finally {
      setIsSavingProse(false)
    }
  }

  const handleUnassign = async (factId: string) => {
    try {
      await onUnassignFact(section.id, factId)
      setFacts(prev => prev.filter(f => f.id !== factId))
    } catch (err) {
      console.error('[SectionDetail] Failed to unassign fact:', err)
    }
  }

  const handleGenerateProse = async () => {
    setIsGenerating(true)
    try {
      const result = await reportsAPI.generateProse(reportId, section.id)
      setProse(result.prose)
      setHasProseChanges(false) // It's already saved
      await onRefresh() // Refresh to get updated proseGeneratedAt
    } catch (err: any) {
      console.error('[SectionDetail] Failed to generate prose:', err)
      alert(err?.response?.data?.error || 'Failed to generate prose')
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h2 className="heading-serif text-2xl text-orchard-bark mb-2">
          {section.displayName}
        </h2>
        <p className="text-sm text-orchard-text-muted">
          {facts.length} fact{facts.length !== 1 ? 's' : ''} assigned to this section
        </p>
      </div>

      {/* Facts section */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-orchard-bark">Assigned Facts</h3>
          <button
            onClick={onRefresh}
            className="text-xs text-orchard-text-muted hover:text-orchard-forest flex items-center gap-1"
          >
            <RefreshCw className="h-3 w-3" />
            Refresh
          </button>
        </div>

        {isLoadingFacts ? (
          <div className="flex items-center justify-center py-8">
            <Loader className="h-5 w-5 text-orchard-forest animate-spin" />
          </div>
        ) : facts.length === 0 ? (
          <div className="text-center py-8 bg-orchard-cream/50 rounded-lg border border-orchard-sage/20">
            <p className="text-orchard-text-muted text-sm">
              No facts assigned to this section yet.
            </p>
            <p className="text-orchard-text-muted text-xs mt-1">
              Assign facts from the Facts tab using the section dropdown.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {facts.map((fact) => (
              <div
                key={fact.id}
                className={cn(
                  'rounded-lg border p-3 flex items-start gap-3',
                  fact.status === 'accepted' ? 'bg-green-50 border-green-200' :
                  fact.status === 'removed' ? 'bg-red-50 border-red-200 opacity-60' :
                  'bg-white border-orchard-sage/30'
                )}
              >
                <div className="flex-1">
                  <p className={cn(
                    'text-sm',
                    fact.status === 'removed' && 'line-through'
                  )}>
                    {fact.editedText || fact.originalText}
                  </p>
                  {/* Citations */}
                  {fact.citations && fact.citations.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {fact.citations.map((citation, idx) => (
                        <CitationChip
                          key={`${citation.document_id}-${citation.page}-${idx}`}
                          documentId={citation.document_id}
                          page={citation.page}
                          spanIds={citation.span_id ? [citation.span_id] : undefined}
                          variant="small"
                        />
                      ))}
                    </div>
                  )}
                </div>
                {/* Unassign button */}
                <button
                  onClick={() => handleUnassign(fact.id)}
                  className="p-1 rounded hover:bg-black/5 text-gray-400 hover:text-red-500"
                  title="Remove from section"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Prose section */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-orchard-bark">Section Prose</h3>
          <div className="flex items-center gap-2">
            <button
              onClick={handleGenerateProse}
              disabled={isGenerating || facts.length === 0}
              className="text-xs px-3 py-1.5 rounded bg-orchard-cream text-orchard-bark hover:bg-orchard-moss/20 disabled:opacity-50 flex items-center gap-1"
            >
              {isGenerating ? (
                <Loader className="h-3 w-3 animate-spin" />
              ) : null}
              Generate Prose
            </button>
            <button
              onClick={handleSaveProse}
              disabled={!hasProseChanges || isSavingProse}
              className={cn(
                'text-xs px-3 py-1.5 rounded flex items-center gap-1',
                hasProseChanges
                  ? 'bg-orchard-forest text-white hover:bg-orchard-forest/90'
                  : 'bg-gray-100 text-gray-400'
              )}
            >
              {isSavingProse ? (
                <Loader className="h-3 w-3 animate-spin" />
              ) : (
                <Save className="h-3 w-3" />
              )}
              Save
            </button>
          </div>
        </div>

        <textarea
          value={prose}
          onChange={(e) => handleProseChange(e.target.value)}
          placeholder="Write or generate prose for this section..."
          className="w-full h-64 rounded-lg border border-orchard-sage/30 p-4 text-sm focus:border-orchard-forest focus:outline-none focus:ring-1 focus:ring-orchard-forest resize-none"
        />

        {section.proseGeneratedAt && (
          <p className="text-xs text-orchard-text-muted mt-2">
            Last generated: {new Date(section.proseGeneratedAt).toLocaleString()}
          </p>
        )}
      </div>
    </div>
  )
}
