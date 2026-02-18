'use client'

import { useState, useCallback, useRef, useEffect } from 'react'
import { ReportFieldValue, FieldVersion, reportFieldsAPI } from '@/lib/api'
import { History, Check, AlertTriangle, Loader, ChevronDown } from '@/components/ui/Icons'
import { cn } from '@/lib/utils'

interface InlineFieldProps {
  reportId: string
  field: ReportFieldValue
  onSaved: (fieldCode: string, updated: ReportFieldValue) => void
}

export function InlineField({ reportId, field, onSaved }: InlineFieldProps) {
  const [value, setValue] = useState(field.value || '')
  const [isDirty, setIsDirty] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [showVersions, setShowVersions] = useState(false)
  const [versions, setVersions] = useState<FieldVersion[]>([])
  const [versionsLoading, setVersionsLoading] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  // Sync external changes
  useEffect(() => {
    setValue(field.value || '')
    setIsDirty(false)
  }, [field.value])

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px'
    }
  }, [value])

  // Close version dropdown on outside click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowVersions(false)
      }
    }
    if (showVersions) document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [showVersions])

  const handleChange = (newValue: string) => {
    setValue(newValue)
    setIsDirty(newValue !== (field.value || ''))
  }

  const handleSave = useCallback(async () => {
    if (!isDirty) return
    setIsSaving(true)
    try {
      const updated = await reportFieldsAPI.update(reportId, field.fieldCode, value || null)
      onSaved(field.fieldCode, updated)
      setIsDirty(false)
    } catch (err) {
      console.error('Failed to save field:', err)
    } finally {
      setIsSaving(false)
    }
  }, [reportId, field.fieldCode, value, isDirty, onSaved])

  // Save on blur
  const handleBlur = () => {
    if (isDirty) handleSave()
  }

  // Ctrl+Enter to save
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      handleSave()
    }
  }

  const loadVersions = async () => {
    if (showVersions) {
      setShowVersions(false)
      return
    }
    setShowVersions(true)
    setVersionsLoading(true)
    try {
      const list = await reportFieldsAPI.getVersions(reportId, field.fieldCode)
      setVersions(list)
    } catch (err) {
      console.error('Failed to load versions:', err)
    } finally {
      setVersionsLoading(false)
    }
  }

  const handleRestore = async (versionId: string) => {
    try {
      const updated = await reportFieldsAPI.restoreVersion(reportId, field.fieldCode, versionId)
      setValue(updated.value || '')
      setIsDirty(false)
      onSaved(field.fieldCode, updated)
      setShowVersions(false)
    } catch (err) {
      console.error('Failed to restore version:', err)
    }
  }

  const isTextarea = field.fieldType === 'textarea'
  const isSelect = field.fieldType === 'select'
  const isDate = field.fieldType === 'date'

  return (
    <div className="group relative">
      <div className="flex items-start gap-3">
        {/* Label */}
        <div className="w-40 flex-shrink-0 pt-2">
          <label className="text-xs font-medium text-orchard-text-muted">
            {field.displayName || field.fieldCode}
            {field.required && <span className="text-red-400 ml-0.5">*</span>}
          </label>
          {field.source && field.source !== 'manual' && (
            <span className="block text-[10px] text-orchard-sage mt-0.5">via {field.source}</span>
          )}
        </div>

        {/* Input */}
        <div className="flex-1 relative">
          {field.conflictFlag && (
            <div className="flex items-center gap-1 text-amber-600 text-[10px] mb-1">
              <AlertTriangle className="h-3 w-3" />
              <span>Conflicting values — review needed</span>
            </div>
          )}

          {isSelect && field.allowedValues ? (
            <div className="relative">
              <select
                value={value}
                onChange={e => handleChange(e.target.value)}
                onBlur={handleBlur}
                className={cn(
                  'w-full appearance-none rounded-lg border bg-white px-3 py-2 text-sm text-orchard-bark',
                  'focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage',
                  isDirty ? 'border-amber-300' : 'border-orchard',
                  field.conflictFlag && 'border-amber-400'
                )}
              >
                <option value="">{field.placeholder || 'Select...'}</option>
                {field.allowedValues.map(v => <option key={v} value={v}>{v}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-orchard-sage" />
            </div>
          ) : isDate ? (
            <input
              type="date"
              value={value}
              onChange={e => handleChange(e.target.value)}
              onBlur={handleBlur}
              onKeyDown={handleKeyDown}
              className={cn(
                'w-full rounded-lg border bg-white px-3 py-2 text-sm text-orchard-bark',
                'focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage',
                isDirty ? 'border-amber-300' : 'border-orchard',
                field.conflictFlag && 'border-amber-400'
              )}
            />
          ) : isTextarea ? (
            <textarea
              ref={textareaRef}
              value={value}
              onChange={e => handleChange(e.target.value)}
              onBlur={handleBlur}
              onKeyDown={handleKeyDown}
              placeholder={field.placeholder || undefined}
              rows={2}
              className={cn(
                'w-full rounded-lg border bg-white px-3 py-2 text-sm text-orchard-bark resize-none',
                'focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage',
                isDirty ? 'border-amber-300' : 'border-orchard',
                field.conflictFlag && 'border-amber-400'
              )}
            />
          ) : (
            <input
              type="text"
              value={value}
              onChange={e => handleChange(e.target.value)}
              onBlur={handleBlur}
              onKeyDown={handleKeyDown}
              placeholder={field.placeholder || undefined}
              className={cn(
                'w-full rounded-lg border bg-white px-3 py-2 text-sm text-orchard-bark',
                'focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage',
                isDirty ? 'border-amber-300' : 'border-orchard',
                field.conflictFlag && 'border-amber-400'
              )}
            />
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 pt-2">
          {isSaving && <Loader className="h-3.5 w-3.5 animate-spin text-orchard-sage" />}
          {isDirty && !isSaving && (
            <button onClick={handleSave} className="p-1 rounded hover:bg-green-50 text-green-600" title="Save (Ctrl+Enter)">
              <Check className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Version history */}
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={loadVersions}
              className="p-1 rounded hover:bg-orchard-cream text-orchard-sage hover:text-orchard-forest opacity-0 group-hover:opacity-100 transition-opacity"
              title="Version history"
            >
              <History className="h-3.5 w-3.5" />
            </button>

            {showVersions && (
              <div className="absolute right-0 top-full mt-1 w-72 max-h-48 overflow-y-auto rounded-lg shadow-lg bg-white border border-orchard z-20">
                {versionsLoading ? (
                  <div className="flex justify-center py-3">
                    <Loader className="h-4 w-4 animate-spin text-orchard-sage" />
                  </div>
                ) : versions.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-orchard-text-muted">No previous versions</p>
                ) : (
                  <div className="py-1">
                    {versions.map(v => (
                      <button
                        key={v.id}
                        onClick={() => handleRestore(v.id)}
                        className="w-full px-3 py-2 text-left hover:bg-orchard-cream transition-colors"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-orchard-text-muted">
                            {new Date(v.createdAt).toLocaleString()}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-orchard-cream text-orchard-sage">{v.source}</span>
                        </div>
                        <p className="text-xs text-orchard-bark mt-0.5 truncate">{v.value || '(empty)'}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
