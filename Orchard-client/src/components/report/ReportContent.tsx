'use client'

import { useMemo, useState } from 'react'
import { ReportFieldValue, ReportSection } from '@/lib/api'
import { InlineField } from './InlineField'
import { SectionInlineEditor } from './SectionInlineEditor'
import { QuestionsBlock } from './QuestionsBlock'
import { ChevronDown, ChevronRight } from '@/components/ui/Icons'

interface ReportContentProps {
  reportId: string
  fields: ReportFieldValue[]
  sections: ReportSection[]
  questions: string[]
  onFieldSaved: (fieldCode: string, updated: ReportFieldValue) => void
  onUpdateProse: (sectionId: string, prose: string) => Promise<void>
  onGenerateProse?: (sectionId: string) => Promise<void>
  onSaveQuestions: (questions: string[]) => Promise<void>
}

const HIDDEN_GROUPS = new Set(['Other'])

/** Group fields by groupName, preserving display_order. Excludes hidden groups. */
function groupFields(fields: ReportFieldValue[]) {
  const groups: { name: string; fields: ReportFieldValue[] }[] = []
  const seen = new Set<string>()

  for (const field of fields) {
    if (field.fieldType === 'question_list' || field.fieldType === 'content_section') continue
    const name = field.groupName || 'Other'
    if (HIDDEN_GROUPS.has(name)) continue
    if (!seen.has(name)) {
      seen.add(name)
      groups.push({ name, fields: [] })
    }
    groups.find(g => g.name === name)!.fields.push(field)
  }
  return groups
}

export function ReportContent({
  reportId,
  fields,
  sections,
  questions,
  onFieldSaved,
  onUpdateProse,
  onGenerateProse,
  onSaveQuestions,
}: ReportContentProps) {
  const fieldGroups = useMemo(() => groupFields(fields), [fields])
  // Field groups collapsed by default; Content Sections open
  const [collapsed, setCollapsed] = useState<Set<string>>(
    () => new Set(fieldGroups.map(g => g.name))
  )

  const toggle = (name: string) => {
    setCollapsed(prev => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="max-w-xl space-y-4">
        {/* Data Fields - grouped, collapsible */}
        {fieldGroups.map(group => {
          const isCollapsed = collapsed.has(group.name)
          return (
            <div key={group.name}>
              <button
                onClick={() => toggle(group.name)}
                className="w-full flex items-center gap-2 pb-1 border-b border-orchard group cursor-pointer"
              >
                {isCollapsed ? (
                  <ChevronRight className="h-3 w-3 text-orchard-sage" />
                ) : (
                  <ChevronDown className="h-3 w-3 text-orchard-sage" />
                )}
                <span className="text-xs font-semibold text-orchard-text-muted uppercase tracking-wider">
                  {group.name}
                </span>
                {isCollapsed && (
                  <span className="text-[10px] text-orchard-text-muted ml-auto">
                    {group.fields.filter(f => f.value).length}/{group.fields.length} filled
                  </span>
                )}
              </button>
              {!isCollapsed && (
                <div className="space-y-3 mt-3">
                  {group.fields.map(field => (
                    <InlineField
                      key={field.fieldCode}
                      reportId={reportId}
                      field={field}
                      onSaved={onFieldSaved}
                    />
                  ))}
                </div>
              )}
            </div>
          )
        })}

        {/* Content Sections */}
        {sections.length > 0 && (() => {
          const isCollapsed = collapsed.has('__sections')
          return (
            <div>
              <button
                onClick={() => toggle('__sections')}
                className="w-full flex items-center gap-2 pb-1 border-b border-orchard cursor-pointer"
              >
                {isCollapsed ? (
                  <ChevronRight className="h-3 w-3 text-orchard-sage" />
                ) : (
                  <ChevronDown className="h-3 w-3 text-orchard-sage" />
                )}
                <span className="text-xs font-semibold text-orchard-text-muted uppercase tracking-wider">
                  Content Sections
                </span>
                {isCollapsed && (
                  <span className="text-[10px] text-orchard-text-muted ml-auto">
                    {sections.filter(s => s.prose).length}/{sections.length} drafted
                  </span>
                )}
              </button>
              {!isCollapsed && (
                <div className="space-y-4 mt-3">
                  {sections.map(section => (
                    <SectionInlineEditor
                      key={section.id}
                      reportId={reportId}
                      section={section}
                      onUpdateProse={onUpdateProse}
                      onGenerateProse={onGenerateProse}
                    />
                  ))}
                </div>
              )}
            </div>
          )
        })()}

        {/* Questions */}
        <QuestionsBlock
          questions={questions}
          onSave={onSaveQuestions}
        />
      </div>
    </div>
  )
}
