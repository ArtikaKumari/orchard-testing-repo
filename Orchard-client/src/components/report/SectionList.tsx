'use client'

import { useState } from 'react'
import { ReportSection, reportsAPI } from '@/lib/api'
import { Plus, Check, FileText, RefreshCw } from '@/components/ui/Icons'
import { cn } from '@/lib/utils'

interface SectionListProps {
  sections: ReportSection[]
  selectedSectionId: string | null
  onSelectSection: (sectionId: string) => void
  onRefresh: () => Promise<void>
  reportId: string
}

export function SectionList({
  sections,
  selectedSectionId,
  onSelectSection,
  onRefresh,
  reportId,
}: SectionListProps) {
  const [isAddingSection, setIsAddingSection] = useState(false)
  const [newSectionName, setNewSectionName] = useState('')
  const [isCreating, setIsCreating] = useState(false)

  const handleCreateSection = async () => {
    if (!newSectionName.trim()) return
    setIsCreating(true)
    try {
      const code = newSectionName.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')
      await reportsAPI.createSection(reportId, {
        code,
        displayName: newSectionName.trim(),
      })
      await onRefresh()
      setNewSectionName('')
      setIsAddingSection(false)
    } catch (err) {
      console.error('[SectionList] Failed to create section:', err)
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-orchard">
        <h3 className="font-semibold text-orchard-bark">Sections</h3>
        <div className="flex items-center gap-1">
          <button
            onClick={onRefresh}
            className="p-1.5 rounded hover:bg-orchard-moss/20 text-orchard-sage"
            title="Refresh"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            onClick={() => setIsAddingSection(true)}
            className="p-1.5 rounded hover:bg-orchard-moss/20 text-orchard-sage"
            title="Add section"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Add section form */}
      {isAddingSection && (
        <div className="p-3 border-b border-orchard bg-white">
          <input
            type="text"
            value={newSectionName}
            onChange={(e) => setNewSectionName(e.target.value)}
            placeholder="Section name..."
            className="w-full text-sm rounded border border-orchard-sage/30 p-2 focus:border-orchard-forest focus:outline-none focus:ring-1 focus:ring-orchard-forest"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCreateSection()
              if (e.key === 'Escape') setIsAddingSection(false)
            }}
            disabled={isCreating}
          />
          <div className="flex justify-end gap-1 mt-2">
            <button
              onClick={() => setIsAddingSection(false)}
              className="px-2 py-1 text-xs rounded hover:bg-gray-100 text-gray-600"
              disabled={isCreating}
            >
              Cancel
            </button>
            <button
              onClick={handleCreateSection}
              disabled={!newSectionName.trim() || isCreating}
              className="px-2 py-1 text-xs rounded bg-orchard-forest text-white hover:bg-orchard-forest/90 disabled:opacity-50"
            >
              Add
            </button>
          </div>
        </div>
      )}

      {/* Section list */}
      <div className="flex-1 overflow-y-auto">
        {sections.length === 0 ? (
          <div className="p-4 text-center text-sm text-orchard-text-muted">
            No sections yet
          </div>
        ) : (
          <div className="py-2">
            {sections.map((section) => (
              <button
                key={section.id}
                onClick={() => onSelectSection(section.id)}
                className={cn(
                  'w-full flex items-center gap-3 px-4 py-3 text-left transition-colors',
                  selectedSectionId === section.id
                    ? 'bg-orchard-moss/20 border-l-2 border-orchard-forest'
                    : 'hover:bg-orchard-moss/10'
                )}
              >
                <FileText className="h-4 w-4 text-orchard-sage flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-orchard-bark truncate">
                    {section.displayName}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    {/* Fact count badge */}
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-orchard-cream text-orchard-text-muted">
                      {section.factCount || 0} fact{(section.factCount || 0) !== 1 ? 's' : ''}
                    </span>
                    {/* Prose status indicator */}
                    {section.prose && (
                      <span className="flex items-center gap-0.5 text-[10px] text-green-600">
                        <Check className="h-2.5 w-2.5" />
                        <span>Prose</span>
                      </span>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
