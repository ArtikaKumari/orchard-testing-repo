'use client'

import { useState, useCallback, useEffect } from 'react'
import { Plus, Trash2, Check, Loader } from '@/components/ui/Icons'

interface QuestionsBlockProps {
  questions: string[]
  onSave: (questions: string[]) => Promise<void>
}

export function QuestionsBlock({ questions, onSave }: QuestionsBlockProps) {
  const [items, setItems] = useState<string[]>(questions)
  const [isDirty, setIsDirty] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    setItems(questions)
    setIsDirty(false)
  }, [questions])

  const handleChange = (idx: number, text: string) => {
    const next = [...items]
    next[idx] = text
    setItems(next)
    setIsDirty(true)
  }

  const handleAdd = () => {
    setItems([...items, ''])
    setIsDirty(true)
  }

  const handleRemove = (idx: number) => {
    setItems(items.filter((_, i) => i !== idx))
    setIsDirty(true)
  }

  const handleSave = useCallback(async () => {
    if (!isDirty) return
    setIsSaving(true)
    try {
      await onSave(items.filter(q => q.trim()))
      setIsDirty(false)
    } catch (err) {
      console.error('Failed to save questions:', err)
    } finally {
      setIsSaving(false)
    }
  }, [items, isDirty, onSave])

  return (
    <div className="rounded-xl border border-orchard bg-white overflow-hidden">
      <div className="px-4 py-3 bg-orchard-cream/30 border-b border-orchard flex items-center justify-between">
        <h4 className="text-sm font-semibold text-orchard-bark">Questions</h4>
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-orchard-cream text-orchard-text-muted">
          {items.filter(q => q.trim()).length}
        </span>
      </div>

      <div className="p-4 space-y-3">
        {items.length === 0 ? (
          <p className="text-xs text-orchard-text-muted">No questions yet.</p>
        ) : (
          items.map((q, idx) => (
            <div key={idx} className="group rounded-lg border border-orchard bg-orchard-cream/20 p-3">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-semibold text-orchard-sage uppercase tracking-wider">Question {idx + 1}</span>
                <button
                  onClick={() => handleRemove(idx)}
                  className="opacity-0 group-hover:opacity-100 p-1 text-orchard-sage hover:text-red-600 transition-opacity"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
              <textarea
                value={q}
                onChange={e => handleChange(idx, e.target.value)}
                rows={2}
                className="w-full rounded-md border border-orchard bg-white px-3 py-2.5 text-sm leading-relaxed text-orchard-bark resize-none focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
                style={{ minHeight: '3.5rem' }}
                onInput={e => {
                  const el = e.target as HTMLTextAreaElement
                  el.style.height = 'auto'
                  el.style.height = el.scrollHeight + 'px'
                }}
              />
            </div>
          ))
        )}

        <button
          onClick={handleAdd}
          className="flex items-center gap-1 text-xs text-orchard-sage hover:text-orchard-forest"
        >
          <Plus className="h-3 w-3" />
          Add Question
        </button>

        {isDirty && (
          <div className="flex justify-end pt-2">
            <button
              onClick={handleSave}
              disabled={isSaving}
              className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-orchard-forest text-white hover:bg-orchard-forest/90 disabled:opacity-50"
            >
              {isSaving ? <Loader className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
              Save Questions
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
