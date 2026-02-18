'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useOrchard } from '@/context/OrchardContext'
import { cn } from '@/lib/utils'
import { FileText, Check, ChevronDown, ChevronRight, ChevronLeft, ListChecks, X, Loader, Plus, Pencil, Trash2 } from '@/components/ui/Icons'
import { documentsAPI, SubDocument, TaskDefinition } from '@/lib/api'

interface DocumentSelectorProps {
  threads?: { id: string; title: string; updatedAt?: string }[]
  selectedThreadId?: string | null
  onThreadSelect?: (threadId: string) => void
  onNewThread?: () => void
  onThreadRename?: (threadId: string, newTitle: string) => Promise<void>
  onThreadDelete?: (threadId: string) => Promise<void>
  threadsLoading?: boolean
  sheldonTasks?: TaskDefinition[]
  onRunTask?: (task: TaskDefinition) => void
  tasksLoading?: boolean
  isCollapsed?: boolean
  onToggleCollapse?: () => void
}

export function DocumentSelector({
  threads = [],
  selectedThreadId,
  onThreadSelect,
  onNewThread,
  onThreadRename,
  onThreadDelete,
  threadsLoading = false,
  sheldonTasks = [],
  onRunTask,
  tasksLoading = false,
  isCollapsed = false,
  onToggleCollapse,
}: DocumentSelectorProps) {
  const {
    documents,
    selectedDocumentIds,
    toggleDocumentSelection,
    selectAllDocuments,
    deselectAllDocuments,
    selectedSubDocs,
    toggleSubDocSelection,
    activeTab,
    selectedMatter,
  } = useOrchard()

  // Sub-document expansion state
  const [expandedDocs, setExpandedDocs] = useState<Set<string>>(new Set())
  const [subDocsByDocId, setSubDocsByDocId] = useState<Record<string, SubDocument[]>>({})
  const [loadingSubDocs, setLoadingSubDocs] = useState<Set<string>>(new Set())

  // Thread editing state
  const [editingThreadId, setEditingThreadId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [isRenaming, setIsRenaming] = useState(false)
  const editInputRef = useRef<HTMLInputElement>(null)

  // Focus input when editing starts
  useEffect(() => {
    if (editingThreadId && editInputRef.current) {
      editInputRef.current.focus()
      editInputRef.current.select()
    }
  }, [editingThreadId])

  const handleStartEdit = useCallback((threadId: string, currentTitle: string, e: React.MouseEvent) => {
    e.stopPropagation()
    setEditingThreadId(threadId)
    setEditTitle(currentTitle)
  }, [])

  const handleCancelEdit = useCallback(() => {
    setEditingThreadId(null)
    setEditTitle('')
  }, [])

  const handleSaveEdit = useCallback(async () => {
    if (!editingThreadId || !editTitle.trim() || isRenaming) return
    
    setIsRenaming(true)
    try {
      await onThreadRename?.(editingThreadId, editTitle.trim())
      setEditingThreadId(null)
      setEditTitle('')
    } catch (err) {
      console.error('Failed to rename thread:', err)
    } finally {
      setIsRenaming(false)
    }
  }, [editingThreadId, editTitle, isRenaming, onThreadRename])

  const handleEditKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleSaveEdit()
    } else if (e.key === 'Escape') {
      handleCancelEdit()
    }
  }, [handleSaveEdit, handleCancelEdit])

  const handleDeleteThread = useCallback(async (threadId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!window.confirm('Delete this conversation? This action cannot be undone.')) {
      return
    }
    try {
      await onThreadDelete?.(threadId)
    } catch (err) {
      console.error('Failed to delete thread:', err)
    }
  }, [onThreadDelete])

  // Toggle document expansion and fetch sub-documents
  const handleToggleExpand = useCallback(async (docId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    
    const newExpanded = new Set(expandedDocs)
    if (newExpanded.has(docId)) {
      newExpanded.delete(docId)
      setExpandedDocs(newExpanded)
      return
    }
    
    newExpanded.add(docId)
    setExpandedDocs(newExpanded)
    
    // Fetch sub-documents if not already loaded
    if (!subDocsByDocId[docId]) {
      setLoadingSubDocs(prev => new Set(prev).add(docId))
      try {
        const result = await documentsAPI.getSubDocuments(docId)
        setSubDocsByDocId(prev => ({ ...prev, [docId]: result.subDocuments }))
      } catch (err) {
        console.error('Failed to load sub-documents:', err)
        setSubDocsByDocId(prev => ({ ...prev, [docId]: [] }))
      } finally {
        setLoadingSubDocs(prev => {
          const newSet = new Set(prev)
          newSet.delete(docId)
          return newSet
        })
      }
    }
  }, [expandedDocs, subDocsByDocId])

  const processedDocs = documents.filter((d) => d.status === 'ragorch-complete')
  const allSelected = processedDocs.length > 0 && processedDocs.every((d) => selectedDocumentIds.has(d.id))
  const someSelected = processedDocs.some((d) => selectedDocumentIds.has(d.id))
  const canRunTasks = selectedDocumentIds.size > 0 && processedDocs.length > 0
  const showSheldonTasks = activeTab === 'sheldon'

  const handleRunTask = useCallback((task: TaskDefinition) => {
    if (!onRunTask || tasksLoading || !canRunTasks) return
    onRunTask(task)
  }, [onRunTask, tasksLoading, canRunTasks])

  return (
    <div className="flex h-full flex-col bg-orchard-cream/50 border-r border-orchard">
      {/* Panel Header with collapse button */}
      <div className="flex items-center justify-between border-b border-orchard px-3 py-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-orchard-text-muted">
          Documents ({selectedDocumentIds.size}/{processedDocs.length})
        </h3>
        <div className="flex items-center gap-1">
          <button
            onClick={selectAllDocuments}
            disabled={allSelected || processedDocs.length === 0}
            className="rounded p-1 text-orchard-sage hover:bg-orchard-moss/20 hover:text-orchard-forest disabled:opacity-30"
            title="Select all"
          >
            <ListChecks className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={deselectAllDocuments}
            disabled={!someSelected}
            className="rounded p-1 text-orchard-sage hover:bg-orchard-moss/20 hover:text-orchard-forest disabled:opacity-30"
            title="Deselect all"
          >
            <X className="h-3.5 w-3.5" />
          </button>
          {onToggleCollapse && (
            <button
              onClick={onToggleCollapse}
              className="p-1 rounded hover:bg-orchard-moss/20 text-orchard-sage hover:text-orchard-forest ml-1"
              title="Collapse panel"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Sheldon Tasks */}
      {showSheldonTasks && (
        <div className="border-b border-orchard/50 p-2">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-[10px] font-semibold uppercase tracking-wide text-orchard-text-muted">
              Tasks
            </h3>
          </div>
          <div className="mt-2 space-y-1">
            {tasksLoading ? (
              <div className="flex items-center gap-2 px-1 py-1 text-[10px] text-orchard-text-muted">
                <Loader className="h-3 w-3 animate-spin" />
                <span>Loading tasks...</span>
              </div>
            ) : sheldonTasks.length === 0 ? (
              <p className="px-1 py-1 text-[10px] text-orchard-text-muted">
                No Sheldon tasks available
              </p>
            ) : (
              sheldonTasks.map((task) => (
                <button
                  key={task.code}
                  onClick={() => handleRunTask(task)}
                  disabled={!canRunTasks || tasksLoading}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors',
                    canRunTasks
                      ? 'text-orchard-bark hover:bg-orchard-cream'
                      : 'text-orchard-text-muted cursor-not-allowed'
                  )}
                  title={
                    !canRunTasks
                      ? 'Select at least one document to run a task'
                      : `Run ${task.displayName}`
                  }
                >
                  <ListChecks className="h-3.5 w-3.5 text-orchard-sage" />
                  <span className="truncate">{task.displayName}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Document List - takes half the space */}
      <div className="flex-1 overflow-y-auto p-2 min-h-0">
        {processedDocs.length === 0 ? (
          <p className="p-3 text-center text-xs text-orchard-text-muted">
            No processed documents available
          </p>
        ) : (
          <div className="space-y-1">
            {processedDocs.map((doc) => {
              const isSelected = selectedDocumentIds.has(doc.id)
              const isExpanded = expandedDocs.has(doc.id)
              const subDocs = subDocsByDocId[doc.id] || []
              const isLoadingSubDocs = loadingSubDocs.has(doc.id)
              const hasSubDocs = subDocs.length > 0 || isLoadingSubDocs
              
              return (
                <div key={doc.id}>
                  <div
                    className={cn(
                      'flex w-full items-center gap-1 rounded-lg px-2 py-2 text-left transition-all',
                      isSelected
                        ? 'bg-orchard-moss/20 ring-1 ring-orchard-sage'
                        : 'hover:bg-orchard-cream'
                    )}
                  >
                    {/* Expand/collapse button */}
                    <button
                      onClick={(e) => handleToggleExpand(doc.id, e)}
                      className="flex-shrink-0 p-0.5 text-orchard-sage hover:text-orchard-forest"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-3 w-3" />
                      ) : (
                        <ChevronRight className="h-3 w-3" />
                      )}
                    </button>
                    
                    {/* Checkbox */}
                    <button
                      onClick={() => toggleDocumentSelection(doc.id)}
                      className={cn(
                        'flex h-4 w-4 flex-shrink-0 items-center justify-center rounded border transition-colors',
                        isSelected
                          ? 'border-orchard-forest bg-orchard-forest text-white'
                          : 'border-orchard-sage hover:border-orchard-forest'
                      )}
                    >
                      {isSelected && <Check className="h-3 w-3" />}
                    </button>
                    
                    <FileText
                      className={cn(
                        'h-4 w-4 flex-shrink-0',
                        isSelected ? 'text-orchard-forest' : 'text-orchard-sage'
                      )}
                    />
                    <span
                      onClick={() => toggleDocumentSelection(doc.id)}
                      className={cn(
                        'flex-1 truncate text-xs cursor-pointer',
                        isSelected ? 'text-orchard-text font-medium' : 'text-orchard-text-muted'
                      )}
                      title={doc.originalFilename || doc.title}
                    >
                      {doc.title || doc.originalFilename}
                    </span>
                    {selectedMatter?.canonicalLoiDocumentId === doc.id && (
                      <span className="flex-shrink-0 rounded bg-blue-100 px-1 py-0.5 text-[9px] font-medium text-blue-700">
                        LOI
                      </span>
                    )}
                  </div>
                  
                  {/* Sub-documents tree */}
                  {isExpanded && (
                    <div className="ml-6 mt-1 space-y-0.5 border-l border-orchard/30 pl-2">
                      {isLoadingSubDocs ? (
                        <div className="flex items-center gap-2 py-1 text-xs text-orchard-text-muted">
                          <Loader className="h-3 w-3 animate-spin" />
                          <span>Loading sub-documents...</span>
                        </div>
                      ) : subDocs.length === 0 ? (
                        <div className="py-1 text-xs text-orchard-text-muted italic">
                          No sub-documents detected
                        </div>
                      ) : (
                        subDocs.map((subDoc) => {
                          const isSubDocSelected = selectedSubDocs.has(subDoc.subDocId)
                          return (
                            <div
                              key={subDoc.subDocId}
                              className={cn(
                                "group flex items-start gap-2 rounded px-2 py-1 hover:bg-orchard-cream/50",
                                isSubDocSelected && "bg-orchard-moss/10"
                              )}
                              title={`${subDoc.inferredTitle}\nPages ${subDoc.startPage + 1}-${subDoc.endPage + 1}`}
                            >
                              {/* Sub-doc checkbox */}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  toggleSubDocSelection(
                                    subDoc.subDocId,
                                    doc.id,
                                    subDoc.startPage,
                                    subDoc.endPage
                                  )
                                }}
                                className={cn(
                                  'flex h-3.5 w-3.5 flex-shrink-0 items-center justify-center rounded border transition-colors mt-0.5',
                                  isSubDocSelected
                                    ? 'border-orchard-forest bg-orchard-forest text-white'
                                    : 'border-orchard-sage/50 hover:border-orchard-forest'
                                )}
                              >
                                {isSubDocSelected && <Check className="h-2.5 w-2.5" />}
                              </button>
                              <FileText className="h-3 w-3 flex-shrink-0 text-orchard-sage/70 mt-0.5" />
                              <div className="min-w-0 flex-1">
                                <div className={cn(
                                  "truncate text-[11px]",
                                  isSubDocSelected ? "text-orchard-text font-medium" : "text-orchard-text-muted"
                                )}>
                                  {subDoc.inferredTitle}
                                </div>
                                <div className="flex items-center gap-2 text-[10px] text-orchard-sage">
                                  <span className="rounded bg-orchard-moss/20 px-1">
                                    {subDoc.subtype?.replace(/_/g, ' ')}
                                  </span>
                                  <span>pp. {subDoc.startPage + 1}-{subDoc.endPage + 1}</span>
                                  {subDoc.specialty && (
                                    <span className="text-orchard-forest">{subDoc.specialty.replace(/_/g, ' ')}</span>
                                  )}
                                  {subDoc.documentDate && (
                                    <span>{subDoc.documentDate}</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          )
                        })
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Conversation history - takes half the space */}
      <div className="flex-1 flex flex-col border-t border-orchard min-h-0">
        <div className="flex items-center justify-between px-3 py-2 border-b border-orchard/50">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-orchard-text-muted">
            Conversation History
          </h3>
          <button
            onClick={onNewThread}
            className="rounded p-1 text-orchard-sage hover:bg-orchard-moss/20 hover:text-orchard-forest"
            title="New chat"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
        {threadsLoading ? (
          <div className="flex items-center justify-center py-4">
            <Loader className="h-3.5 w-3.5 animate-spin text-orchard-sage" />
          </div>
        ) : threads.length === 0 ? (
          <p className="text-[10px] text-orchard-text-muted p-3">
            No conversations yet.
          </p>
        ) : (
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {threads.map((thread) => {
              const isEditing = editingThreadId === thread.id
              const isSelected = selectedThreadId === thread.id

              return (
                <div
                  key={thread.id}
                  className={cn(
                    'group flex w-full items-center gap-1 rounded px-2 py-1 text-left text-xs transition-all',
                    isSelected
                      ? 'bg-orchard-moss/20 ring-1 ring-orchard-sage'
                      : 'hover:bg-orchard-cream'
                  )}
                >
                  {isEditing ? (
                    <input
                      ref={editInputRef}
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      onKeyDown={handleEditKeyDown}
                      onBlur={handleSaveEdit}
                      disabled={isRenaming}
                      className="flex-1 min-w-0 bg-white border border-orchard-sage rounded px-1 py-0.5 text-xs focus:outline-none focus:ring-1 focus:ring-orchard-forest"
                    />
                  ) : (
                    <button
                      onClick={() => onThreadSelect?.(thread.id)}
                      className="flex-1 min-w-0 truncate text-left"
                    >
                      {thread.title}
                    </button>
                  )}
                  
                  {/* Action buttons - visible on hover or when selected */}
                  {!isEditing && (
                    <div className={cn(
                      'flex items-center gap-0.5 flex-shrink-0',
                      'opacity-0 group-hover:opacity-100 transition-opacity',
                      isSelected && 'opacity-100'
                    )}>
                      <button
                        onClick={(e) => handleStartEdit(thread.id, thread.title, e)}
                        className="p-0.5 rounded text-orchard-sage hover:text-orchard-forest hover:bg-orchard-moss/20"
                        title="Rename"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        onClick={(e) => handleDeleteThread(thread.id, e)}
                        className="p-0.5 rounded text-orchard-sage hover:text-red-600 hover:bg-red-50"
                        title="Delete"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

    </div>
  )
}

