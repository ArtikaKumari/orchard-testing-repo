'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { NavToggle } from '@/components/navigation/NavToggle'
import {
  Leaf,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Save,
  Loader,
  Plus,
  X,
  Trash2,
} from '@/components/ui/Icons'
import { factQueriesAPI, FactQuery, SectionInfo } from '@/lib/api'
import { cn } from '@/lib/utils'

interface QueryEditorProps {
  query: FactQuery
  isExpanded: boolean
  onToggle: () => void
  onSave: (id: string, updates: Partial<FactQuery>) => Promise<void>
  onDelete: (id: string) => Promise<void>
}

function QueryEditor({ query, isExpanded, onToggle, onSave, onDelete }: QueryEditorProps) {
  const [question, setQuestion] = useState(query.question)
  const [semanticTerms, setSemanticTerms] = useState(query.searchTerms?.semantic?.join('\n') || '')
  const [keywordTerms, setKeywordTerms] = useState(query.searchTerms?.keyword?.join('\n') || '')
  const [promptTemplate, setPromptTemplate] = useState(query.promptTemplate)
  const [outputGuidance, setOutputGuidance] = useState(query.outputGuidance || '')
  const [displayOrder, setDisplayOrder] = useState(query.displayOrder)
  const [isSaving, setIsSaving] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [hasChanges, setHasChanges] = useState(false)

  // Track changes
  useEffect(() => {
    const currentSemanticTerms = query.searchTerms?.semantic?.join('\n') || ''
    const currentKeywordTerms = query.searchTerms?.keyword?.join('\n') || ''

    const changed =
      question !== query.question ||
      semanticTerms !== currentSemanticTerms ||
      keywordTerms !== currentKeywordTerms ||
      promptTemplate !== query.promptTemplate ||
      outputGuidance !== (query.outputGuidance || '') ||
      displayOrder !== query.displayOrder

    setHasChanges(changed)
  }, [question, semanticTerms, keywordTerms, promptTemplate, outputGuidance, displayOrder, query])

  const handleSave = async () => {
    setIsSaving(true)
    try {
      const updates: Partial<FactQuery> = {
        question,
        searchTerms: {
          semantic: semanticTerms.split('\n').map(s => s.trim()).filter(Boolean),
          keyword: keywordTerms.split('\n').map(s => s.trim()).filter(Boolean),
        },
        promptTemplate,
        outputGuidance: outputGuidance || undefined,
        displayOrder,
      }
      await onSave(query.id, updates)
      setHasChanges(false)
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!window.confirm(`Delete query "${query.queryCode}"? This cannot be undone.`)) return
    setIsDeleting(true)
    try {
      await onDelete(query.id)
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <div className="rounded-xl border border-orchard bg-white overflow-hidden">
      {/* Header */}
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-orchard-cream/50 transition-colors"
      >
        <div className="flex items-center gap-3">
          {isExpanded ? (
            <ChevronDown className="h-4 w-4 text-orchard-sage" />
          ) : (
            <ChevronRight className="h-4 w-4 text-orchard-sage" />
          )}
          <div className="text-left">
            <h3 className="font-medium text-orchard-bark">{query.queryCode}</h3>
            <p className="text-xs text-orchard-text-muted truncate max-w-md">{query.question}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {hasChanges && (
            <span className="text-xs text-amber-600 bg-amber-50 px-2 py-0.5 rounded">
              Unsaved
            </span>
          )}
          <span className="text-xs text-orchard-sage">#{query.displayOrder}</span>
        </div>
      </button>

      {/* Expanded content */}
      {isExpanded && (
        <div className="border-t border-orchard p-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Display Order */}
            <div>
              <label className="block text-xs font-medium text-orchard-text-muted mb-1">
                Display Order
              </label>
              <input
                type="number"
                value={displayOrder}
                onChange={(e) => setDisplayOrder(parseInt(e.target.value) || 0)}
                className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
              />
            </div>

            {/* Query Code (read-only) */}
            <div>
              <label className="block text-xs font-medium text-orchard-text-muted mb-1">
                Query Code
              </label>
              <input
                type="text"
                value={query.queryCode}
                readOnly
                className="w-full rounded-lg border border-orchard bg-gray-50 px-3 py-2 text-sm text-gray-500"
              />
            </div>
          </div>

          {/* Question */}
          <div>
            <label className="block text-xs font-medium text-orchard-text-muted mb-1">
              Question
              <span className="font-normal text-orchard-sage ml-1">(what to extract)</span>
            </label>
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              rows={2}
              className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage resize-none"
            />
          </div>

          {/* Search Terms */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-orchard-text-muted mb-1">
                Semantic Search Terms
                <span className="font-normal text-orchard-sage ml-1">(one per line)</span>
              </label>
              <textarea
                value={semanticTerms}
                onChange={(e) => setSemanticTerms(e.target.value)}
                rows={4}
                placeholder="natural language queries..."
                className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm font-mono focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage resize-y"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-orchard-text-muted mb-1">
                Keyword Search Terms
                <span className="font-normal text-orchard-sage ml-1">(one per line)</span>
              </label>
              <textarea
                value={keywordTerms}
                onChange={(e) => setKeywordTerms(e.target.value)}
                rows={4}
                placeholder="exact keywords..."
                className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm font-mono focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage resize-y"
              />
            </div>
          </div>

          {/* Prompt Template */}
          <div>
            <label className="block text-xs font-medium text-orchard-text-muted mb-1">
              Prompt Template
              <span className="font-normal text-orchard-sage ml-1">(extraction instructions)</span>
            </label>
            <textarea
              value={promptTemplate}
              onChange={(e) => setPromptTemplate(e.target.value)}
              rows={8}
              className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm font-mono focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage resize-y"
            />
            <p className="mt-1 text-xs text-orchard-text-muted">
              {promptTemplate.length.toLocaleString()} characters
            </p>
          </div>

          {/* Output Guidance */}
          <div>
            <label className="block text-xs font-medium text-orchard-text-muted mb-1">
              Output Guidance
              <span className="font-normal text-orchard-sage ml-1">(optional format hints)</span>
            </label>
            <textarea
              value={outputGuidance}
              onChange={(e) => setOutputGuidance(e.target.value)}
              rows={3}
              placeholder="Optional guidance for output formatting..."
              className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage resize-none"
            />
          </div>

          {/* Actions */}
          <div className="flex justify-between pt-2">
            <button
              onClick={handleDelete}
              disabled={isDeleting || isSaving}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
            >
              {isDeleting ? (
                <Loader className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              <span>Delete</span>
            </button>

            <button
              onClick={handleSave}
              disabled={!hasChanges || isSaving}
              className={cn(
                'flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors',
                hasChanges
                  ? 'bg-orchard-forest text-white hover:bg-orchard-forest/90'
                  : 'bg-orchard-cream text-orchard-text-muted cursor-not-allowed'
              )}
            >
              {isSaving ? (
                <>
                  <Loader className="h-4 w-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

interface CreateQueryFormProps {
  sectionCode: string
  onClose: () => void
  onCreate: (query: FactQuery) => void
}

function CreateQueryForm({ sectionCode, onClose, onCreate }: CreateQueryFormProps) {
  const [queryCode, setQueryCode] = useState('')
  const [question, setQuestion] = useState('')
  const [displayOrder, setDisplayOrder] = useState(1)
  const [isCreating, setIsCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isValid = queryCode.trim() && question.trim()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isValid) return

    setIsCreating(true)
    setError(null)

    try {
      const newQuery = await factQueriesAPI.create({
        sectionCode,
        queryCode: queryCode.toLowerCase().replace(/\s+/g, '_'),
        displayOrder,
        question: question.trim(),
        searchTerms: { semantic: [], keyword: [] },
        promptTemplate: `Extract facts related to: ${question}\n\nReturn JSON with facts array.`,
        active: true,
      })
      onCreate(newQuery)
      onClose()
    } catch (err) {
      console.error('Failed to create query:', err)
      setError('Failed to create query. Please try again.')
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
      <div className="w-full max-w-lg bg-white rounded-xl shadow-xl m-4">
        <div className="flex items-center justify-between border-b border-orchard px-4 py-3">
          <h3 className="font-medium text-orchard-bark">
            New Query for "{sectionCode}"
          </h3>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-orchard-sage hover:bg-orchard-cream hover:text-orchard-forest"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {error && (
            <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-orchard-text-muted mb-1">
                Query Code <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={queryCode}
                onChange={(e) => setQueryCode(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))}
                placeholder="e.g., date_of_birth"
                className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-orchard-text-muted mb-1">
                Display Order
              </label>
              <input
                type="number"
                value={displayOrder}
                onChange={(e) => setDisplayOrder(parseInt(e.target.value) || 1)}
                className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-orchard-text-muted mb-1">
              Question <span className="text-red-500">*</span>
            </label>
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              rows={2}
              placeholder="What is the claimant's date of birth?"
              className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-orchard px-4 py-2 text-sm font-medium text-orchard-bark hover:bg-orchard-cream transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isValid || isCreating}
              className={cn(
                'flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors',
                isValid
                  ? 'bg-orchard-forest text-white hover:bg-orchard-forest/90'
                  : 'bg-orchard-cream text-orchard-text-muted cursor-not-allowed'
              )}
            >
              {isCreating ? (
                <>
                  <Loader className="h-4 w-4 animate-spin" />
                  <span>Creating...</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>Create Query</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function FactQueriesPage() {
  const [sections, setSections] = useState<SectionInfo[]>([])
  const [queriesBySection, setQueriesBySection] = useState<Record<string, FactQuery[]>>({})
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [expandedSection, setExpandedSection] = useState<string | null>(null)
  const [expandedQuery, setExpandedQuery] = useState<string | null>(null)
  const [showCreateForm, setShowCreateForm] = useState<string | null>(null)

  // Load sections and queries
  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true)
      setError(null)
      try {
        const sectionList = await factQueriesAPI.listSections()
        setSections(sectionList)

        // Load queries for each section
        const queriesMap: Record<string, FactQuery[]> = {}
        for (const section of sectionList) {
          const queries = await factQueriesAPI.list(section.sectionCode)
          queriesMap[section.sectionCode] = queries.sort((a, b) => a.displayOrder - b.displayOrder)
        }
        setQueriesBySection(queriesMap)

        // Expand first section by default
        if (sectionList.length > 0) {
          setExpandedSection(sectionList[0].sectionCode)
        }
      } catch (err) {
        console.error('Failed to load fact queries:', err)
        setError('Failed to load fact queries')
      } finally {
        setIsLoading(false)
      }
    }
    loadData()
  }, [])

  const handleSaveQuery = useCallback(async (id: string, updates: Partial<FactQuery>) => {
    try {
      const updated = await factQueriesAPI.update(id, updates)
      setQueriesBySection(prev => {
        const next = { ...prev }
        for (const sectionCode of Object.keys(next)) {
          next[sectionCode] = next[sectionCode].map(q =>
            q.id === id ? updated : q
          ).sort((a, b) => a.displayOrder - b.displayOrder)
        }
        return next
      })
    } catch (err) {
      console.error('Failed to save query:', err)
      throw err
    }
  }, [])

  const handleDeleteQuery = useCallback(async (id: string) => {
    try {
      await factQueriesAPI.delete(id, true)
      setQueriesBySection(prev => {
        const next = { ...prev }
        for (const sectionCode of Object.keys(next)) {
          next[sectionCode] = next[sectionCode].filter(q => q.id !== id)
        }
        return next
      })
      // Update section counts
      setSections(prev => prev.map(s => ({
        ...s,
        queryCount: (queriesBySection[s.sectionCode]?.filter(q => q.id !== id) || []).length,
      })))
    } catch (err) {
      console.error('Failed to delete query:', err)
      throw err
    }
  }, [queriesBySection])

  const handleCreateQuery = useCallback((newQuery: FactQuery) => {
    setQueriesBySection(prev => ({
      ...prev,
      [newQuery.sectionCode]: [...(prev[newQuery.sectionCode] || []), newQuery]
        .sort((a, b) => a.displayOrder - b.displayOrder),
    }))
    setSections(prev => prev.map(s =>
      s.sectionCode === newQuery.sectionCode
        ? { ...s, queryCount: s.queryCount + 1 }
        : s
    ))
    setExpandedQuery(newQuery.id)
  }, [])

  return (
    <div className="flex min-h-screen flex-col bg-orchard-cream">
      {/* Header */}
      <header className="sticky top-0 z-10 h-16 flex-shrink-0 border-b border-orchard bg-orchard-parchment px-6">
        <div className="flex h-full items-center justify-between">
          <div className="flex items-center gap-4">
            <NavToggle />
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orchard-forest text-white">
                <Leaf className="h-5 w-5" />
              </div>
              <div>
                <h1 className="heading-serif text-lg leading-tight">Fact Queries</h1>
                <p className="text-xs text-orchard-text-muted">
                  Configure extraction queries
                </p>
              </div>
            </div>
          </div>

          <Link
            href="/"
            className="flex items-center gap-2 rounded-lg border border-orchard bg-white px-3 py-2 text-sm text-orchard-bark hover:bg-orchard-cream transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Workspace</span>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-auto p-6">
        <div className="mx-auto max-w-4xl">
          <div className="mb-6">
            <h2 className="heading-serif text-2xl mb-2">Section & Query Management</h2>
            <p className="text-orchard-text-muted">
              Configure the fact-queries used for section extraction. Each query defines a question,
              search terms, and an extraction prompt.
            </p>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader className="h-6 w-6 animate-spin text-orchard-sage" />
            </div>
          ) : error ? (
            <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          ) : sections.length === 0 ? (
            <div className="rounded-lg bg-orchard-cream px-4 py-8 text-center text-orchard-text-muted">
              No sections found. Seed fact-queries using the database migration scripts.
            </div>
          ) : (
            <div className="space-y-4">
              {sections.map((section) => (
                <div key={section.sectionCode} className="rounded-xl border border-orchard bg-white overflow-hidden">
                  {/* Section header */}
                  <button
                    onClick={() => setExpandedSection(
                      expandedSection === section.sectionCode ? null : section.sectionCode
                    )}
                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-orchard-cream/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      {expandedSection === section.sectionCode ? (
                        <ChevronDown className="h-5 w-5 text-orchard-forest" />
                      ) : (
                        <ChevronRight className="h-5 w-5 text-orchard-sage" />
                      )}
                      <div className="text-left">
                        <h3 className="font-medium text-orchard-bark">
                          {section.sectionCode.replace(/_/g, ' ')}
                        </h3>
                        <p className="text-xs text-orchard-text-muted">
                          {section.queryCount} queries
                        </p>
                      </div>
                    </div>
                  </button>

                  {/* Section queries */}
                  {expandedSection === section.sectionCode && (
                    <div className="border-t border-orchard p-4 space-y-3">
                      {(queriesBySection[section.sectionCode] || []).map((query) => (
                        <QueryEditor
                          key={query.id}
                          query={query}
                          isExpanded={expandedQuery === query.id}
                          onToggle={() => setExpandedQuery(
                            expandedQuery === query.id ? null : query.id
                          )}
                          onSave={handleSaveQuery}
                          onDelete={handleDeleteQuery}
                        />
                      ))}

                      {/* Add new query button */}
                      <button
                        onClick={() => setShowCreateForm(section.sectionCode)}
                        className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-dashed border-orchard-sage/30 text-orchard-sage hover:text-orchard-forest hover:border-orchard-forest hover:bg-orchard-moss/10 transition-colors"
                      >
                        <Plus className="h-4 w-4" />
                        <span className="text-sm font-medium">Add Query</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Create Query Modal */}
      {showCreateForm && (
        <CreateQueryForm
          sectionCode={showCreateForm}
          onClose={() => setShowCreateForm(null)}
          onCreate={handleCreateQuery}
        />
      )}
    </div>
  )
}
