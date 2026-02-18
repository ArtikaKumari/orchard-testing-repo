'use client'

import { useState, useEffect } from 'react'
import { ReportFieldValue } from '@/lib/api'
import { Save, AlertTriangle, Loader } from '@/components/ui/Icons'
import { cn } from '@/lib/utils'

interface FieldEditorProps {
  field: ReportFieldValue
  onSave: (fieldCode: string, value: string | null) => Promise<void>
}

export function FieldEditor({ field, onSave }: FieldEditorProps) {
  const [value, setValue] = useState(field.value || '')
  const [isSaving, setIsSaving] = useState(false)
  const [hasChanges, setHasChanges] = useState(false)

  // Reset when field changes
  useEffect(() => {
    setValue(field.value || '')
    setHasChanges(false)
  }, [field.fieldCode, field.value])

  const handleChange = (newValue: string) => {
    setValue(newValue)
    setHasChanges(newValue !== (field.value || ''))
  }

  const handleSave = async () => {
    setIsSaving(true)
    try {
      await onSave(field.fieldCode, value || null)
      setHasChanges(false)
    } catch (err) {
      console.error('[FieldEditor] Save failed:', err)
    } finally {
      setIsSaving(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && field.fieldType !== 'textarea') {
      e.preventDefault()
      if (hasChanges) handleSave()
    }
  }

  return (
    <div className="p-6 max-w-2xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h2 className="heading-serif text-2xl text-orchard-bark mb-1">
          {field.displayName || field.fieldCode}
        </h2>
        {field.groupName && (
          <p className="text-sm text-orchard-text-muted">{field.groupName}</p>
        )}
        {field.required && (
          <span className="text-xs text-red-500 mt-1 inline-block">Required</span>
        )}
      </div>

      {/* Input */}
      <div className="mb-4">
        {field.fieldType === 'select' && field.allowedValues ? (
          <select
            value={value}
            onChange={(e) => handleChange(e.target.value)}
            className="w-full rounded-lg border border-orchard-sage/30 p-3 text-sm focus:border-orchard-forest focus:outline-none focus:ring-1 focus:ring-orchard-forest bg-white"
          >
            <option value="">Select...</option>
            {field.allowedValues.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        ) : field.fieldType === 'textarea' ? (
          <textarea
            value={value}
            onChange={(e) => handleChange(e.target.value)}
            placeholder={field.placeholder || ''}
            className="w-full h-40 rounded-lg border border-orchard-sage/30 p-3 text-sm focus:border-orchard-forest focus:outline-none focus:ring-1 focus:ring-orchard-forest resize-none"
          />
        ) : field.fieldType === 'date' ? (
          <input
            type="date"
            value={value}
            onChange={(e) => handleChange(e.target.value)}
            className="w-full rounded-lg border border-orchard-sage/30 p-3 text-sm focus:border-orchard-forest focus:outline-none focus:ring-1 focus:ring-orchard-forest"
          />
        ) : (
          <input
            type="text"
            value={value}
            onChange={(e) => handleChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={field.placeholder || ''}
            className="w-full rounded-lg border border-orchard-sage/30 p-3 text-sm focus:border-orchard-forest focus:outline-none focus:ring-1 focus:ring-orchard-forest"
          />
        )}
      </div>

      {/* Save button */}
      <div className="flex items-center justify-between">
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

        {/* Provenance info */}
        <div className="text-xs text-orchard-text-muted">
          {field.source !== 'manual' && (
            <span className={cn(
              'inline-flex items-center gap-1 px-2 py-0.5 rounded-full',
              field.source === 'clickup' && 'bg-purple-50 text-purple-700',
              field.source === 'loi' && 'bg-blue-50 text-blue-700',
              field.source === 'agent' && 'bg-green-50 text-green-700',
            )}>
              {field.source === 'clickup' ? 'From ClickUp' :
               field.source === 'loi' ? 'From LOI' :
               field.source === 'agent' ? 'Agent-extracted' : field.source}
            </span>
          )}
          {field.updatedAt && (
            <span className="ml-2">
              Updated {new Date(field.updatedAt).toLocaleDateString()}
            </span>
          )}
        </div>
      </div>

      {/* Conflict banner */}
      {field.conflictFlag && (
        <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <span className="text-sm font-medium text-amber-800">
              Conflict detected
            </span>
          </div>
          <p className="text-xs text-amber-700">
            This field was updated from multiple sources. The current value may need review.
            Saving a new value will resolve the conflict.
          </p>
        </div>
      )}
    </div>
  )
}
