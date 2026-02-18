'use client'

import { useState, useMemo } from 'react'
import { ReportFieldValue, ReportSection } from '@/lib/api'
import {
  ChevronDown,
  Check,
  FileText,
  AlertTriangle,
  MessageSquare,
  Plus,
} from '@/components/ui/Icons'
import { cn } from '@/lib/utils'

export type SelectedItem =
  | { type: 'field'; id: string }
  | { type: 'section'; id: string }
  | { type: 'question'; id: string }

interface ReportNavigatorProps {
  fields: ReportFieldValue[]
  sections: ReportSection[]
  selectedItem: SelectedItem | null
  onSelectItem: (item: SelectedItem) => void
  onAddSection?: () => void
}

/** Group fields by groupName for collapsible display */
function groupFields(fields: ReportFieldValue[]) {
  const groups: Record<string, ReportFieldValue[]> = {}
  for (const field of fields) {
    if (field.fieldType === 'question_list') continue // handled separately
    if (field.fieldType === 'content_section') continue // handled via sections
    const group = field.groupName || 'Other'
    if (!groups[group]) groups[group] = []
    groups[group].push(field)
  }
  return groups
}

export function ReportNavigator({
  fields,
  sections,
  selectedItem,
  onSelectItem,
  onAddSection,
}: ReportNavigatorProps) {
  const [fieldsExpanded, setFieldsExpanded] = useState(true)
  const [sectionsExpanded, setSectionsExpanded] = useState(true)
  const [questionsExpanded, setQuestionsExpanded] = useState(true)

  const fieldGroups = useMemo(() => groupFields(fields), [fields])
  const questionField = useMemo(
    () => fields.find(f => f.fieldType === 'question_list'),
    [fields]
  )

  // Parse questions from the question_list field
  const questions: string[] = useMemo(() => {
    if (!questionField?.value) return []
    try {
      return JSON.parse(questionField.value)
    } catch {
      return []
    }
  }, [questionField])

  // Stats
  const filledFields = fields.filter(
    f => f.value && f.fieldType !== 'question_list' && f.fieldType !== 'content_section'
  ).length
  const totalFields = fields.filter(
    f => f.fieldType !== 'question_list' && f.fieldType !== 'content_section'
  ).length
  const conflictCount = fields.filter(f => f.conflictFlag).length
  const sectionsWithProse = sections.filter(s => s.prose).length

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-4 py-3 border-b border-orchard">
        <h3 className="font-semibold text-orchard-bark text-sm">Report Builder</h3>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Data Fields section */}
        <div>
          <button
            onClick={() => setFieldsExpanded(!fieldsExpanded)}
            className="w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-orchard-moss/10"
          >
            <div className="flex items-center gap-2">
              <ChevronDown
                className={cn('h-3.5 w-3.5 text-orchard-sage transition-transform', !fieldsExpanded && '-rotate-90')}
              />
              <span className="text-xs font-semibold text-orchard-bark uppercase tracking-wide">
                Data Fields
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {conflictCount > 0 && (
                <span className="flex items-center gap-0.5 text-[10px] text-amber-600">
                  <AlertTriangle className="h-2.5 w-2.5" />
                  {conflictCount}
                </span>
              )}
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-orchard-cream text-orchard-text-muted">
                {filledFields}/{totalFields}
              </span>
            </div>
          </button>

          {fieldsExpanded && (
            <div className="pb-1">
              {Object.entries(fieldGroups).map(([groupName, groupFields]) => (
                <div key={groupName}>
                  <div className="px-4 py-1">
                    <span className="text-[10px] font-medium text-orchard-text-muted uppercase tracking-wider">
                      {groupName}
                    </span>
                  </div>
                  {groupFields.map((field) => (
                    <button
                      key={field.fieldCode}
                      onClick={() => onSelectItem({ type: 'field', id: field.fieldCode })}
                      className={cn(
                        'w-full flex items-center gap-2 px-4 py-1.5 text-left text-sm transition-colors',
                        selectedItem?.type === 'field' && selectedItem.id === field.fieldCode
                          ? 'bg-orchard-moss/20 border-l-2 border-orchard-forest'
                          : 'hover:bg-orchard-moss/10'
                      )}
                    >
                      <span className="flex-1 truncate text-orchard-bark">
                        {field.displayName || field.fieldCode}
                      </span>
                      {field.conflictFlag ? (
                        <AlertTriangle className="h-3 w-3 text-amber-500 flex-shrink-0" />
                      ) : field.value ? (
                        <Check className="h-3 w-3 text-green-500 flex-shrink-0" />
                      ) : field.required ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-red-300 flex-shrink-0" />
                      ) : null}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Content Sections */}
        <div>
          <button
            onClick={() => setSectionsExpanded(!sectionsExpanded)}
            className="w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-orchard-moss/10 border-t border-orchard"
          >
            <div className="flex items-center gap-2">
              <ChevronDown
                className={cn('h-3.5 w-3.5 text-orchard-sage transition-transform', !sectionsExpanded && '-rotate-90')}
              />
              <span className="text-xs font-semibold text-orchard-bark uppercase tracking-wide">
                Content Sections
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-orchard-cream text-orchard-text-muted">
                {sectionsWithProse}/{sections.length}
              </span>
              {onAddSection && (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    onAddSection()
                  }}
                  className="p-0.5 rounded hover:bg-orchard-moss/20 text-orchard-sage"
                >
                  <Plus className="h-3 w-3" />
                </button>
              )}
            </div>
          </button>

          {sectionsExpanded && (
            <div className="pb-1">
              {sections.map((section) => (
                <button
                  key={section.id}
                  onClick={() => onSelectItem({ type: 'section', id: section.id })}
                  className={cn(
                    'w-full flex items-center gap-2 px-4 py-1.5 text-left text-sm transition-colors',
                    selectedItem?.type === 'section' && selectedItem.id === section.id
                      ? 'bg-orchard-moss/20 border-l-2 border-orchard-forest'
                      : 'hover:bg-orchard-moss/10'
                  )}
                >
                  <FileText className="h-3.5 w-3.5 text-orchard-sage flex-shrink-0" />
                  <span className="flex-1 truncate text-orchard-bark">
                    {section.displayName}
                  </span>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] px-1 py-0.5 rounded bg-orchard-cream text-orchard-text-muted">
                      {section.factCount || 0}
                    </span>
                    {section.prose && (
                      <Check className="h-2.5 w-2.5 text-green-500" />
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Questions */}
        {(questions.length > 0 || questionField) && (
          <div>
            <button
              onClick={() => setQuestionsExpanded(!questionsExpanded)}
              className="w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-orchard-moss/10 border-t border-orchard"
            >
              <div className="flex items-center gap-2">
                <ChevronDown
                  className={cn('h-3.5 w-3.5 text-orchard-sage transition-transform', !questionsExpanded && '-rotate-90')}
                />
                <span className="text-xs font-semibold text-orchard-bark uppercase tracking-wide">
                  Questions
                </span>
              </div>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-orchard-cream text-orchard-text-muted">
                {questions.length}
              </span>
            </button>

            {questionsExpanded && (
              <div className="pb-1">
                {questions.length === 0 ? (
                  <div className="px-4 py-2 text-xs text-orchard-text-muted">
                    No questions extracted yet
                  </div>
                ) : (
                  questions.map((_q, idx) => (
                    <button
                      key={idx}
                      onClick={() => onSelectItem({ type: 'question', id: String(idx) })}
                      className={cn(
                        'w-full flex items-center gap-2 px-4 py-1.5 text-left text-sm transition-colors',
                        selectedItem?.type === 'question' && selectedItem.id === String(idx)
                          ? 'bg-orchard-moss/20 border-l-2 border-orchard-forest'
                          : 'hover:bg-orchard-moss/10'
                      )}
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-orchard-sage flex-shrink-0" />
                      <span className="flex-1 truncate text-orchard-bark">
                        Q{idx + 1}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
