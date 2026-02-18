'use client'

import { useState, useEffect } from 'react'
import { Fact, factsAPI } from '@/lib/api'
import { CitationChip } from '@/components/chat/CitationChip'
import {
  ChevronDown, ChevronRight, ChevronLeft, Loader, FileSearch,
} from '@/components/ui/Icons'
import { cn } from '@/lib/utils'

/** The 5 fact extraction categories */
const FACT_CATEGORIES = [
  { code: 'claimant_background', name: 'Claimant Background' },
  { code: 'initial_treatment', name: 'Initial Treatment' },
  { code: 'comprehensive_summary', name: 'Comprehensive Summary' },
  { code: 'past_treatment', name: 'Past Treatment' },
  { code: 'radiology_reports', name: 'Radiology Reports' },
] as const

interface ReportFactsSidebarProps {
  matterId: string
  isExpanded: boolean
  onToggle: () => void
}

export function ReportFactsSidebar({
  matterId,
  isExpanded,
  onToggle,
}: ReportFactsSidebarProps) {
  const [facts, setFacts] = useState<Fact[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set())

  // Load all facts for the matter
  useEffect(() => {
    if (!matterId) return
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      try {
        const allFacts = await factsAPI.listByMatter(matterId)
        if (!cancelled) setFacts(allFacts.filter(f => f.status === 'accepted' || f.status === 'pending'))
      } catch (err) {
        console.error('[ReportFactsSidebar] Failed to load facts:', err)
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [matterId])

  // Group facts by category
  const factsByCategory = new Map<string, Fact[]>()
  for (const cat of FACT_CATEGORIES) {
    factsByCategory.set(cat.code, [])
  }
  for (const fact of facts) {
    if (fact.category && factsByCategory.has(fact.category)) {
      factsByCategory.get(fact.category)!.push(fact)
    }
  }

  const toggleCategory = (code: string) => {
    setExpandedCategories(prev => {
      const next = new Set(prev)
      if (next.has(code)) next.delete(code)
      else next.add(code)
      return next
    })
  }

  if (!isExpanded) {
    return (
      <div className="border-r border-orchard bg-orchard-cream/50">
        <button
          onClick={onToggle}
          className="w-full flex items-center justify-center p-2 text-orchard-sage hover:text-orchard-forest hover:bg-orchard-moss/10 transition-colors"
          title="Show Fact Categories"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    )
  }

  return (
    <div className="w-80 flex-shrink-0 border-r border-orchard bg-orchard-cream/50 flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-orchard">
        <div className="flex items-center gap-2">
          <FileSearch className="h-4 w-4 text-orchard-forest" />
          <span className="font-medium text-sm text-orchard-bark">Fact Categories</span>
        </div>
        <button
          onClick={onToggle}
          className="p-1 rounded hover:bg-orchard-moss/20 text-orchard-sage hover:text-orchard-forest"
          title="Collapse"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      {/* Category list */}
      <div className="flex-1 overflow-y-auto">
        {isLoading ? (
          <div className="flex justify-center py-4">
            <Loader className="h-4 w-4 animate-spin text-orchard-sage" />
          </div>
        ) : (
          FACT_CATEGORIES.map(cat => {
            const catFacts = factsByCategory.get(cat.code) || []
            const isOpen = expandedCategories.has(cat.code)

            return (
              <div key={cat.code} className="border-b border-orchard last:border-b-0">
                <button
                  onClick={() => toggleCategory(cat.code)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-orchard-moss/10 transition-colors"
                >
                  {isOpen ? (
                    <ChevronDown className="h-3 w-3 text-orchard-sage flex-shrink-0" />
                  ) : (
                    <ChevronRight className="h-3 w-3 text-orchard-sage flex-shrink-0" />
                  )}
                  <span className="flex-1 text-xs font-medium text-orchard-bark truncate">{cat.name}</span>
                  {catFacts.length > 0 && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-orchard-cream text-orchard-text-muted">
                      {catFacts.length}
                    </span>
                  )}
                </button>

                {isOpen && (
                  <div className="px-3 pb-2">
                    {catFacts.length === 0 ? (
                      <p className="text-[10px] text-orchard-text-muted py-1">No facts extracted</p>
                    ) : (
                      <div className="space-y-1.5">
                        {catFacts.map(fact => (
                          <div key={fact.id} className="rounded-lg bg-white border border-orchard p-2">
                            <p className="text-xs text-orchard-bark leading-relaxed">
                              {fact.editedText || fact.originalText}
                            </p>
                            {fact.citations && fact.citations.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {(() => {
                                  const grouped = new Map<string, { documentId: string; page: number; spanIds: string[]; title?: string }>()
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
                                  return Array.from(grouped.values()).map((g) => (
                                    <CitationChip
                                      key={`${g.documentId}-${g.page}`}
                                      documentId={g.documentId}
                                      page={g.page}
                                      spanIds={g.spanIds.length > 0 ? g.spanIds : undefined}
                                      title={g.title}
                                      variant="small"
                                    />
                                  ))
                                })()}
                              </div>
                            )}
                            <div className="flex items-center gap-2 mt-1">
                              <span className={cn(
                                'text-[10px] px-1 py-0.5 rounded',
                                fact.status === 'accepted' ? 'bg-green-50 text-green-600' :
                                fact.status === 'removed' ? 'bg-red-50 text-red-500' :
                                'bg-gray-50 text-gray-500'
                              )}>
                                {fact.status}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
