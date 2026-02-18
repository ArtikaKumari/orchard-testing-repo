'use client'

import { useState, useCallback, useRef, useEffect } from 'react'
import { Fact, ReportSection } from '@/lib/api'
import { CitationChip } from './CitationChip'
import { Check, X, HelpCircle, MoreVertical, CheckCircle, XCircle, Loader } from '@/components/ui/Icons'
import { cn } from '@/lib/utils'

interface FactCardProps {
  fact: Fact
  sections?: ReportSection[]
  // Selection for batch operations
  selectable?: boolean
  selected?: boolean
  onSelect?: (factId: string) => void
  // Citation retrieval
  onGetCitations?: (factId: string) => void
  citationsLoading?: boolean
  // Retry extraction
  onRetry?: (factId: string) => void
  retryLoading?: boolean
  // CRUD operations
  onUpdate?: (factId: string, updates: { editedText?: string; status?: Fact['status'] }) => Promise<void>
  onDelete?: (factId: string) => Promise<void>
  onAssignSections?: (factId: string, sectionIds: string[]) => Promise<void>
}

export function FactCard({
  fact,
  sections = [],
  selectable = false,
  selected = false,
  onSelect,
  onGetCitations,
  citationsLoading = false,
  onRetry,
  retryLoading = false,
  onUpdate,
  onDelete,
  onAssignSections,
}: FactCardProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [editText, setEditText] = useState(fact.editedText || fact.originalText)
  const [showMenu, setShowMenu] = useState(false)
  const [showSectionDropdown, setShowSectionDropdown] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const sectionDropdownRef = useRef<HTMLDivElement>(null)
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null)

  // Get the display text (edited or original)
  const displayText = fact.editedText || fact.originalText

  // Get assigned section IDs
  const assignedSectionIds = fact.sectionAssignments?.map(a => a.sectionId) || []

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowMenu(false)
      }
      if (sectionDropdownRef.current && !sectionDropdownRef.current.contains(e.target as Node)) {
        setShowSectionDropdown(false)
      }
    }
    if (showMenu || showSectionDropdown) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showMenu, showSectionDropdown])

  // Auto-resize textarea and focus when editing starts
  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus()
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px'
    }
  }, [isEditing])

  const handleStartEdit = useCallback(() => {
    setEditText(fact.editedText || fact.originalText)
    setIsEditing(true)
    setShowMenu(false)
  }, [fact.editedText, fact.originalText])

  const handleCancelEdit = useCallback(() => {
    setEditText(fact.editedText || fact.originalText)
    setIsEditing(false)
  }, [fact.editedText, fact.originalText])

  const handleSaveEdit = useCallback(async () => {
    if (!onUpdate || editText === displayText) {
      setIsEditing(false)
      return
    }
    setIsSaving(true)
    try {
      await onUpdate(fact.id, { editedText: editText })
      setIsEditing(false)
    } catch (err) {
      console.error('[FactCard] Failed to save edit:', err)
    } finally {
      setIsSaving(false)
    }
  }, [onUpdate, fact.id, editText, displayText])

  // Cycle through statuses: pending -> accepted -> removed -> pending
  const handleStatusCycle = useCallback(async () => {
    if (!onUpdate || isSaving) return
    const nextStatus: Record<Fact['status'], Fact['status']> = {
      pending: 'accepted',
      accepted: 'removed',
      removed: 'pending',
    }
    const newStatus = nextStatus[fact.status]
    setIsSaving(true)
    try {
      await onUpdate(fact.id, { status: newStatus })
    } catch (err) {
      console.error('[FactCard] Failed to update status:', err)
    } finally {
      setIsSaving(false)
    }
  }, [onUpdate, fact.id, fact.status, isSaving])

  const handleDelete = useCallback(async () => {
    if (!onDelete) return
    setIsSaving(true)
    try {
      await onDelete(fact.id)
    } catch (err) {
      console.error('[FactCard] Failed to delete:', err)
      setIsDeleting(false)
    } finally {
      setIsSaving(false)
    }
  }, [onDelete, fact.id])

  const handleSectionToggle = useCallback(async (sectionId: string) => {
    if (!onAssignSections) return
    const newAssignments = assignedSectionIds.includes(sectionId)
      ? assignedSectionIds.filter(id => id !== sectionId)
      : [...assignedSectionIds, sectionId]
    try {
      await onAssignSections(fact.id, newAssignments)
    } catch (err) {
      console.error('[FactCard] Failed to update section assignments:', err)
    }
  }, [onAssignSections, fact.id, assignedSectionIds])

  // Status icon component
  const StatusIcon = () => {
    const iconClasses = 'h-4 w-4'
    
    const icon = (() => {
      switch (fact.status) {
        case 'accepted':
          return <CheckCircle className={cn(iconClasses, 'text-green-600')} />
        case 'removed':
          return <XCircle className={cn(iconClasses, 'text-red-400')} />
        default: // pending
          return <HelpCircle className={cn(iconClasses, 'text-yellow-500')} />
      }
    })()

    return (
      <button
        onClick={handleStatusCycle}
        disabled={isSaving}
        className="flex-shrink-0 hover:scale-110 transition-transform disabled:opacity-50"
        title={`Status: ${fact.status} (click to change)`}
      >
        {icon}
      </button>
    )
  }

  // Delete confirmation overlay
  if (isDeleting) {
    return (
      <div className="flex items-center justify-between gap-3 py-2 px-3 bg-red-50 rounded-lg border border-red-200">
        <span className="text-sm text-red-700">Delete this fact?</span>
        <div className="flex gap-2">
          <button
            onClick={handleDelete}
            disabled={isSaving}
            className="px-3 py-1 text-xs font-medium rounded bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
          >
            Delete
          </button>
          <button
            onClick={() => setIsDeleting(false)}
            disabled={isSaving}
            className="px-3 py-1 text-xs font-medium rounded bg-white text-gray-700 border border-gray-300 hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'group flex items-start gap-2 py-2 border-b border-orchard-sage/10 last:border-b-0',
        isSaving && 'opacity-60',
        selected && 'bg-orchard-moss/10'
      )}
    >
      {/* Selection checkbox */}
      {selectable && (
        <button
          onClick={() => onSelect?.(fact.id)}
          className={cn(
            'flex h-4 w-4 flex-shrink-0 items-center justify-center rounded border transition-colors mt-0.5',
            selected
              ? 'border-orchard-forest bg-orchard-forest text-white'
              : 'border-orchard-sage hover:border-orchard-forest'
          )}
        >
          {selected && <Check className="h-3 w-3" />}
        </button>
      )}

      {/* Status indicator */}
      <div className="pt-0.5">
        <StatusIcon />
      </div>

      {/* Main content */}
      <div className="flex-1 min-w-0">
        {isEditing ? (
          <div className="space-y-2">
            <textarea
              ref={textareaRef}
              value={editText}
              onChange={(e) => {
                setEditText(e.target.value)
                e.target.style.height = 'auto'
                e.target.style.height = e.target.scrollHeight + 'px'
              }}
              className="w-full text-sm rounded border border-orchard-sage/30 p-2 focus:border-orchard-forest focus:outline-none focus:ring-1 focus:ring-orchard-forest resize-none bg-white"
              disabled={isSaving}
            />
            <div className="flex justify-end gap-1">
              <button
                onClick={handleCancelEdit}
                disabled={isSaving}
                className="p-1.5 rounded hover:bg-gray-100 text-gray-500"
                title="Cancel"
              >
                <X className="h-4 w-4" />
              </button>
              <button
                onClick={handleSaveEdit}
                disabled={isSaving}
                className="p-1.5 rounded hover:bg-green-50 text-green-600"
                title="Save"
              >
                <Check className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Top row: text + kebab menu */}
            <div className="flex items-start gap-2">
              <p
                className={cn(
                  'text-sm text-orchard-text flex-1 cursor-pointer hover:text-orchard-forest transition-colors',
                  fact.status === 'removed' && 'line-through text-gray-400'
                )}
                onClick={handleStartEdit}
                title="Click to edit"
              >
                {displayText}
              </p>

              {/* Retry loading indicator */}
              {retryLoading && (
                <div className="flex items-center gap-1 flex-shrink-0">
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] rounded bg-orchard-forest/20 text-orchard-forest animate-pulse">
                    <Loader className="h-2.5 w-2.5 animate-spin" />
                    <span>retrying</span>
                  </span>
                </div>
              )}

              {/* Kebab menu */}
              <div className="flex-shrink-0" ref={menuRef}>
                <button
                  ref={menuButtonRef}
                  onClick={() => {
                    if (!showMenu && menuButtonRef.current) {
                      const rect = menuButtonRef.current.getBoundingClientRect()
                      setMenuPos({ top: rect.bottom + 4, left: rect.right })
                    }
                    setShowMenu(!showMenu)
                  }}
                  className="p-1 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors"
                  title="Actions"
                >
                  <MoreVertical className="h-4 w-4" />
                </button>

                {showMenu && menuPos && (
                  <div
                    className="fixed w-44 rounded-md shadow-lg bg-white border border-orchard-sage/20 z-50"
                    style={{ top: menuPos.top, left: menuPos.left - 176 }}
                  >
                    <div className="py-1">
                      {/* Assign to Section */}
                      {sections.length > 0 && (
                        <div className="relative" ref={sectionDropdownRef}>
                          <button
                            onClick={() => setShowSectionDropdown(!showSectionDropdown)}
                            className="w-full px-3 py-2 text-left text-sm text-gray-700 hover:bg-orchard-cream flex items-center justify-between"
                          >
                            <span>Assign to Section</span>
                            <span className="text-xs text-gray-400">
                              {assignedSectionIds.length > 0 ? `(${assignedSectionIds.length})` : ''}
                            </span>
                          </button>
                          {showSectionDropdown && (
                            <div className="absolute right-full top-0 mr-1 w-48 rounded-md shadow-lg bg-white border border-orchard-sage/20 z-30">
                              <div className="py-1 max-h-40 overflow-y-auto">
                                {sections.map((section) => (
                                  <button
                                    key={section.id}
                                    onClick={() => handleSectionToggle(section.id)}
                                    className={cn(
                                      'w-full px-3 py-1.5 text-left text-xs hover:bg-orchard-cream flex items-center gap-2',
                                      assignedSectionIds.includes(section.id) && 'bg-orchard-moss/10'
                                    )}
                                  >
                                    <span
                                      className={cn(
                                        'w-3 h-3 rounded border flex items-center justify-center flex-shrink-0',
                                        assignedSectionIds.includes(section.id)
                                          ? 'bg-orchard-forest border-orchard-forest text-white'
                                          : 'border-gray-300'
                                      )}
                                    >
                                      {assignedSectionIds.includes(section.id) && (
                                        <Check className="h-2 w-2" />
                                      )}
                                    </span>
                                    <span className="truncate">{section.displayName}</span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Get Citations */}
                      {onGetCitations && (
                        <button
                          onClick={() => {
                            onGetCitations(fact.id)
                            setShowMenu(false)
                          }}
                          disabled={citationsLoading}
                          className="w-full px-3 py-2 text-left text-sm text-gray-700 hover:bg-orchard-cream disabled:opacity-50 flex items-center gap-2"
                        >
                          {citationsLoading ? (
                            <>
                              <Loader className="h-3 w-3 animate-spin" />
                              <span>Finding citations...</span>
                            </>
                          ) : (
                            'Get Citations'
                          )}
                        </button>
                      )}

                      {/* Retry Extraction */}
                      {onRetry && (
                        <button
                          onClick={() => {
                            console.log('[FactCard] Retry clicked for fact:', fact.id)
                            onRetry(fact.id)
                            setShowMenu(false)
                          }}
                          disabled={retryLoading}
                          className="w-full px-3 py-2 text-left text-sm text-gray-700 hover:bg-orchard-cream disabled:opacity-50 flex items-center gap-2"
                        >
                          {retryLoading ? (
                            <>
                              <Loader className="h-3 w-3 animate-spin" />
                              <span>Retrying...</span>
                            </>
                          ) : (
                            'Retry Query'
                          )}
                        </button>
                      )}

                      {/* Edit */}
                      <button
                        onClick={handleStartEdit}
                        className="w-full px-3 py-2 text-left text-sm text-gray-700 hover:bg-orchard-cream"
                      >
                        Edit
                      </button>

                      {/* Delete */}
                      <button
                        onClick={() => {
                          setIsDeleting(true)
                          setShowMenu(false)
                        }}
                        className="w-full px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Citations row beneath text, grouped by page */}
            {citationsLoading ? (
              <div className="flex items-center gap-1 mt-1">
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] rounded bg-orchard-sage/20 text-orchard-sage animate-pulse">
                  <Loader className="h-2.5 w-2.5 animate-spin" />
                  <span>p.--</span>
                </span>
              </div>
            ) : fact.citations && fact.citations.length > 0 ? (
              <div className="flex flex-wrap gap-1 mt-1">
                {(() => {
                  // Group citations by (document_id, page) and merge span_ids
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
            ) : null}
          </>
        )}
      </div>
    </div>
  )
}
