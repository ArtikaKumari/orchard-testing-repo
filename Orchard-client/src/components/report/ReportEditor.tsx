'use client'

import { ReportFieldValue, ReportSection } from '@/lib/api'
import { SelectedItem } from './ReportNavigator'
import { FieldEditor } from './FieldEditor'
import { SectionEditor } from './SectionEditor'
import { QuestionEditor } from './QuestionEditor'
import { FileText } from '@/components/ui/Icons'

interface ReportEditorProps {
  reportId: string
  selectedItem: SelectedItem | null
  fields: ReportFieldValue[]
  sections: ReportSection[]
  questions: string[]
  onSaveField: (fieldCode: string, value: string | null) => Promise<void>
  onSaveQuestions: (questions: string[]) => Promise<void>
  onUpdateProse: (sectionId: string, prose: string) => Promise<void>
  onUnassignFact: (sectionId: string, factId: string) => Promise<void>
  onRefresh: () => Promise<void>
}

export function ReportEditor({
  reportId,
  selectedItem,
  fields,
  sections,
  questions,
  onSaveField,
  onSaveQuestions,
  onUpdateProse,
  onUnassignFact,
  onRefresh,
}: ReportEditorProps) {
  // No selection
  if (!selectedItem) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <FileText className="mx-auto h-12 w-12 text-orchard-sage mb-3" />
          <p className="text-orchard-text-muted text-sm">
            Select a field, section, or question to edit
          </p>
        </div>
      </div>
    )
  }

  // Field editor
  if (selectedItem.type === 'field') {
    const field = fields.find(f => f.fieldCode === selectedItem.id)
    if (!field) {
      return (
        <div className="flex h-full items-center justify-center">
          <p className="text-orchard-text-muted">Field not found</p>
        </div>
      )
    }
    return <FieldEditor field={field} onSave={onSaveField} />
  }

  // Section editor
  if (selectedItem.type === 'section') {
    const section = sections.find(s => s.id === selectedItem.id)
    if (!section) {
      return (
        <div className="flex h-full items-center justify-center">
          <p className="text-orchard-text-muted">Section not found</p>
        </div>
      )
    }
    return (
      <SectionEditor
        reportId={reportId}
        section={section}
        onUpdateProse={onUpdateProse}
        onUnassignFact={onUnassignFact}
        onRefresh={onRefresh}
      />
    )
  }

  // Question editor
  if (selectedItem.type === 'question') {
    const idx = parseInt(selectedItem.id, 10)
    const questionText = questions[idx] || ''
    return (
      <QuestionEditor
        questionIndex={idx}
        questionText={questionText}
        onSaveQuestions={onSaveQuestions}
        allQuestions={questions}
      />
    )
  }

  return null
}
