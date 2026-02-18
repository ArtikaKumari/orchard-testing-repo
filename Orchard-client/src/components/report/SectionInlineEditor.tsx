'use client'

import { useState, useCallback, useRef, useEffect } from 'react'
import { ReportSection, Fact, reportsAPI } from '@/lib/api'
import { CitationChip } from '@/components/chat/CitationChip'
import { Loader, Check, ChevronDown, ChevronRight } from '@/components/ui/Icons'
import { cn } from '@/lib/utils'

interface SectionInlineEditorProps {
  reportId: string
  section: ReportSection
  onUpdateProse: (sectionId: string, prose: string) => Promise<void>
  onGenerateProse?: (sectionId: string) => Promise<void>
}

/** Group all citations from a list of facts by (document_id, page) */
function groupCitations(facts: Fact[]) {
  const grouped = new Map<string, { documentId: string; page: number; spanIds: string[]; title?: string }>()
  for (const fact of facts) {
    if (!fact.citations) continue
    for (const c of fact.citations) {
      const key = `${c.document_id}:${c.page}`
      const existing = grouped.get(key)
      if (existing) {
        if (c.span_id) existing.spanIds.push(c.span_id)
      } else {
        grouped.set(key, {
          documentId: c.document_id,
          page: c.page,
          spanIds: c.span_id ? [c.span_id] : [],
          title: c.document_title,
        })
      }
    }
  }
  return Array.from(grouped.values())
}

export function SectionInlineEditor({
  reportId,
  section,
  onUpdateProse,
  onGenerateProse,
}: SectionInlineEditorProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [prose, setProse] = useState(section.prose || '')
  const [isDirty, setIsDirty] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [sectionFacts, setSectionFacts] = useState<Fact[]>([])
  const [factsLoaded, setFactsLoaded] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    setProse(section.prose || '')
    setIsDirty(false)
  }, [section.prose])

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = Math.max(80, textareaRef.current.scrollHeight) + 'px'
    }
  }, [prose])

  // Load section facts on mount to get citation data
  useEffect(() => {
    if (factsLoaded || !section.factCount) return
    let cancelled = false
    const load = async () => {
      try {
        const full = await reportsAPI.getSection(reportId, section.id)
        if (!cancelled && full.facts) {
          setSectionFacts(full.facts.filter(f => f.status === 'accepted' || f.status === 'pending'))
        }
      } catch (err) {
        console.error('[SectionInlineEditor] Failed to load section facts:', err)
      } finally {
        if (!cancelled) setFactsLoaded(true)
      }
    }
    load()
    return () => { cancelled = true }
  }, [reportId, section.id, section.factCount, factsLoaded])

  const handleChange = (newProse: string) => {
    setProse(newProse)
    setIsDirty(newProse !== (section.prose || ''))
  }

  const handleSave = useCallback(async () => {
    if (!isDirty) return
    setIsSaving(true)
    try {
      await onUpdateProse(section.id, prose)
      setIsDirty(false)
    } catch (err) {
      console.error('Failed to save prose:', err)
    } finally {
      setIsSaving(false)
    }
  }, [section.id, prose, isDirty, onUpdateProse])

  const handleBlur = () => {
    if (isDirty) handleSave()
  }

  const handleGenerate = async () => {
    if (!onGenerateProse) return
    setIsGenerating(true)
    try {
      await onGenerateProse(section.id)
    } finally {
      setIsGenerating(false)
    }
  }

  const factCount = section.factCount || 0
  const citationGroups = groupCitations(sectionFacts)

  return (
    <div className="rounded-xl border border-orchard bg-white overflow-hidden">
      {/* Section header — clickable to expand/collapse */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full px-4 py-3 bg-orchard-cream/30 flex items-center gap-2 cursor-pointer hover:bg-orchard-cream/50 transition-colors"
      >
        {isExpanded ? (
          <ChevronDown className="h-3 w-3 text-orchard-sage flex-shrink-0" />
        ) : (
          <ChevronRight className="h-3 w-3 text-orchard-sage flex-shrink-0" />
        )}
        <h4 className="text-sm font-semibold text-orchard-bark flex-1 text-left">{section.displayName}</h4>
        <div className="flex items-center gap-2">
          {factCount > 0 && (
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-orchard-moss/20 text-orchard-forest">
              {factCount} fact{factCount !== 1 ? 's' : ''}
            </span>
          )}
          {section.prose && <Check className="h-3.5 w-3.5 text-green-500" />}
        </div>
      </button>

      {isExpanded && (
        <>
          {/* Citation chips */}
          {citationGroups.length > 0 && (
            <div className="flex flex-wrap gap-1 px-4 py-2 border-t border-orchard">
              {citationGroups.map((g) => (
                <CitationChip
                  key={`${g.documentId}-${g.page}`}
                  documentId={g.documentId}
                  page={g.page}
                  spanIds={g.spanIds.length > 0 ? g.spanIds : undefined}
                  title={g.title}
                  variant="small"
                />
              ))}
            </div>
          )}

          {/* Prose editor */}
          <div className="p-4 border-t border-orchard">
            <textarea
              ref={textareaRef}
              value={prose}
              onChange={e => handleChange(e.target.value)}
              onBlur={handleBlur}
              placeholder="Section prose..."
              rows={3}
              className={cn(
                'w-full rounded-lg border bg-white px-3 py-2 text-sm text-orchard-bark resize-none',
                'focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage',
                isDirty ? 'border-amber-300' : 'border-orchard'
              )}
            />

            {/* Actions */}
            <div className="flex items-center justify-between mt-2">
              <div className="flex items-center gap-2">
                {onGenerateProse && factCount > 0 && (
                  <button
                    onClick={handleGenerate}
                    disabled={isGenerating}
                    className="text-xs text-orchard-forest hover:underline disabled:opacity-50"
                  >
                    {isGenerating ? 'Generating...' : 'Generate from facts'}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                {isSaving && <Loader className="h-3 w-3 animate-spin text-orchard-sage" />}
                {isDirty && !isSaving && (
                  <button onClick={handleSave} className="flex items-center gap-1 px-2 py-1 text-xs rounded bg-orchard-forest text-white hover:bg-orchard-forest/90">
                    <Check className="h-3 w-3" /> Save
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
