'use client'

import { useState, useEffect } from 'react'
import { Save, Loader } from '@/components/ui/Icons'
import { cn } from '@/lib/utils'

interface QuestionEditorProps {
  questionIndex: number
  questionText: string
  onSaveQuestions: (questions: string[]) => Promise<void>
  allQuestions: string[]
}

export function QuestionEditor({
  questionIndex,
  questionText,
  onSaveQuestions,
  allQuestions,
}: QuestionEditorProps) {
  const [text, setText] = useState(questionText)
  const [isSaving, setIsSaving] = useState(false)
  const [hasChanges, setHasChanges] = useState(false)

  useEffect(() => {
    setText(questionText)
    setHasChanges(false)
  }, [questionText, questionIndex])

  const handleChange = (newText: string) => {
    setText(newText)
    setHasChanges(newText !== questionText)
  }

  const handleSave = async () => {
    setIsSaving(true)
    try {
      const updated = [...allQuestions]
      updated[questionIndex] = text
      await onSaveQuestions(updated)
      setHasChanges(false)
    } catch (err) {
      console.error('[QuestionEditor] Save failed:', err)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="p-6 max-w-2xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h2 className="heading-serif text-2xl text-orchard-bark mb-1">
          Question {questionIndex + 1}
        </h2>
        <p className="text-sm text-orchard-text-muted">
          From Letter of Instruction
        </p>
      </div>

      {/* Question text (editable) */}
      <div className="mb-4">
        <label className="block text-xs font-medium text-orchard-text-muted mb-1">
          Question Text
        </label>
        <textarea
          value={text}
          onChange={(e) => handleChange(e.target.value)}
          className="w-full h-32 rounded-lg border border-orchard-sage/30 p-3 text-sm focus:border-orchard-forest focus:outline-none focus:ring-1 focus:ring-orchard-forest resize-none"
        />
      </div>

      {/* Save */}
      <button
        onClick={handleSave}
        disabled={!hasChanges || isSaving}
        className={cn(
          'text-sm px-4 py-2 rounded-lg flex items-center gap-2',
          hasChanges
            ? 'bg-orchard-forest text-white hover:bg-orchard-forest/90'
            : 'bg-gray-100 text-gray-400 cursor-default'
        )}
      >
        {isSaving ? (
          <Loader className="h-4 w-4 animate-spin" />
        ) : (
          <Save className="h-4 w-4" />
        )}
        Save
      </button>
    </div>
  )
}
