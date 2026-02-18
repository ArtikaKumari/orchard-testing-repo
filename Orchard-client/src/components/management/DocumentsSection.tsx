'use client'

import { useState, useEffect, useCallback } from 'react'
import { useOrchard } from '@/context/OrchardContext'
import { documentsAPI, mattersAPI, Document } from '@/lib/api'
import { FileText, Trash2, Loader, AlertCircle, RefreshCw } from '@/components/ui/Icons'
import { cn } from '@/lib/utils'

// Status badge styling
function getStatusStyle(status: string) {
  switch (status) {
    case 'ragorch-complete':
      return 'bg-green-100 text-green-700'
    case 'ragorch-processing':
    case 'uploaded':
      return 'bg-amber-100 text-amber-700'
    case 'ragorch-failed':
      return 'bg-red-100 text-red-700'
    default:
      return 'bg-gray-100 text-gray-600'
  }
}

function getStatusLabel(status: string) {
  switch (status) {
    case 'ragorch-complete':
      return 'Ready'
    case 'ragorch-processing':
      return 'Processing'
    case 'uploaded':
      return 'Uploaded'
    case 'ragorch-failed':
      return 'Failed'
    default:
      return status
  }
}

export function DocumentsSection() {
  const { selectedMatter, selectedOrganisation, refreshDocuments, refreshMatters } = useOrchard()

  const [documents, setDocuments] = useState<Document[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [extractingId, setExtractingId] = useState<string | null>(null)
  const [settingCanonicalId, setSettingCanonicalId] = useState<string | null>(null)

  // Load documents when matter changes
  const loadDocuments = useCallback(async () => {
    if (!selectedMatter) {
      setDocuments([])
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      const docs = await documentsAPI.list(selectedMatter.id)
      setDocuments(docs)
    } catch (err: any) {
      console.error('Failed to load documents:', err)
      setError(err.response?.data?.error || 'Failed to load documents')
    } finally {
      setIsLoading(false)
    }
  }, [selectedMatter])

  useEffect(() => {
    loadDocuments()
  }, [loadDocuments])

  // Poll while any LOI document is being extracted
  useEffect(() => {
    const hasExtracting = documents.some(
      (d) => d.metadata?.loi_extraction?.status === 'extracting'
    )
    if (!hasExtracting) return

    const interval = setInterval(loadDocuments, 3000)
    return () => clearInterval(interval)
  }, [documents, loadDocuments])

  const handleDelete = async (doc: Document) => {
    const confirmMessage = `Are you sure you want to delete "${doc.title || doc.originalFilename}"?\n\nThis will permanently remove the document and all associated data (chunks, images, task outputs). This action cannot be undone.`
    
    if (!window.confirm(confirmMessage)) {
      return
    }

    setDeletingId(doc.id)
    setError(null)

    try {
      await documentsAPI.delete(doc.id)
      // Remove from local state
      setDocuments((prev) => prev.filter((d) => d.id !== doc.id))
      // Also refresh the global documents context (for workspace)
      refreshDocuments()
    } catch (err: any) {
      console.error('Failed to delete document:', err)
      setError(err.response?.data?.error || 'Failed to delete document')
    } finally {
      setDeletingId(null)
    }
  }

  const handleExtractLOI = async (doc: Document) => {
    setExtractingId(doc.id)
    setError(null)
    try {
      await documentsAPI.extractLOI(doc.id)
      await loadDocuments()
      // Refresh matter to pick up updated canonicalLoiDocumentId
      await refreshMatters()
    } catch (err: any) {
      const msg = err.response?.data?.error || 'LOI extraction failed'
      setError(msg)
    } finally {
      setExtractingId(null)
    }
  }

  const handleSetCanonical = async (doc: Document) => {
    if (!selectedOrganisation || !selectedMatter) return
    setSettingCanonicalId(doc.id)
    setError(null)
    try {
      await mattersAPI.setCanonicalLOI(selectedOrganisation.id, selectedMatter.id, doc.id)
      // Refresh matter to pick up updated canonicalLoiDocumentId
      await refreshMatters()
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to set canonical LOI')
    } finally {
      setSettingCanonicalId(null)
    }
  }

  const isCanonicalLOI = (doc: Document) => selectedMatter?.canonicalLoiDocumentId === doc.id

  // Show placeholder when no matter is selected
  if (!selectedMatter) {
    return (
      <section className="rounded-xl border border-orchard bg-orchard-parchment p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-orchard-moss/20">
            <FileText className="h-5 w-5 text-orchard-sage" />
          </div>
          <div>
            <h2 className="heading-serif text-lg text-orchard-text-muted">Documents</h2>
          </div>
        </div>
        <p className="py-4 text-center text-sm text-orchard-text-muted">
          Select a matter to view and manage its documents.
        </p>
      </section>
    )
  }

  return (
    <section className="rounded-xl border border-orchard bg-orchard-parchment p-6">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-orchard-moss/20">
            <FileText className="h-5 w-5 text-orchard-forest" />
          </div>
          <div>
            <h2 className="heading-serif text-lg">Documents</h2>
            <p className="text-sm text-orchard-text-muted">
              {isLoading ? (
                'Loading...'
              ) : (
                <>
                  {documents.length} document{documents.length !== 1 ? 's' : ''} in{' '}
                  <span className="font-medium">{selectedMatter.title}</span>
                </>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Loading State */}
      {isLoading ? (
        <div className="flex items-center justify-center py-8">
          <Loader className="h-6 w-6 animate-spin text-orchard-sage" />
        </div>
      ) : documents.length === 0 ? (
        <p className="py-4 text-center text-sm text-orchard-text-muted">
          No documents uploaded to this matter yet.
        </p>
      ) : (
        <div className="space-y-2">
          {documents.map((doc) => {
            const isDeleting = deletingId === doc.id
            return (
              <div
                key={doc.id}
                className={cn(
                  'flex items-center justify-between rounded-lg border border-orchard bg-white px-4 py-3 transition-colors',
                  isDeleting && 'opacity-50'
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <p className="truncate text-sm font-medium text-orchard-bark">
                      {doc.title || doc.originalFilename}
                    </p>
                    <span
                      className={cn(
                        'flex-shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase',
                        getStatusStyle(doc.status)
                      )}
                    >
                      {getStatusLabel(doc.status)}
                    </span>
                    {isCanonicalLOI(doc) && (
                      <span className="flex-shrink-0 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-medium text-blue-700">
                        Canonical LOI
                      </span>
                    )}
                    {doc.categoryCode === 'LOI' && doc.metadata?.loi_extraction?.status === 'extracting' && (
                      <span className="flex-shrink-0 inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-medium text-blue-700">
                        <Loader className="h-2.5 w-2.5 animate-spin" />
                        Extracting
                      </span>
                    )}
                    {doc.categoryCode === 'LOI' && doc.metadata?.loi_extraction?.status === 'failed' && (
                      <span className="flex-shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-medium text-red-700" title={doc.metadata?.loi_extraction?.error || 'Extraction failed'}>
                        Extraction failed
                      </span>
                    )}
                    {doc.categoryCode === 'LOI' && doc.metadata?.loi_extraction?.skipped && (
                      <span className="flex-shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700" title="Document exceeds 20 pages — check category is correct">
                        Too large for LOI
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-orchard-text-muted">
                    {doc.categoryName && (
                      <span>{doc.categoryName}</span>
                    )}
                    {doc.title && doc.originalFilename && doc.title !== doc.originalFilename && (
                      <span className="truncate font-mono">{doc.originalFilename}</span>
                    )}
                  </div>
                </div>

                <div className="ml-4 flex items-center gap-1 flex-shrink-0">
                  {/* LOI actions */}
                  {doc.categoryCode === 'LOI' && doc.status === 'ragorch-complete' && (
                    <>
                      {!isCanonicalLOI(doc) && (
                        <button
                          onClick={() => handleSetCanonical(doc)}
                          disabled={settingCanonicalId === doc.id}
                          className="rounded-lg px-2 py-1.5 text-[10px] text-orchard-sage hover:bg-blue-50 hover:text-blue-600 disabled:opacity-50"
                          title="Set as canonical LOI for this matter"
                        >
                          {settingCanonicalId === doc.id ? (
                            <Loader className="h-3 w-3 animate-spin" />
                          ) : (
                            'Set as LOI'
                          )}
                        </button>
                      )}
                      <button
                        onClick={() => handleExtractLOI(doc)}
                        disabled={extractingId === doc.id}
                        className="rounded-lg p-1.5 text-orchard-sage hover:bg-orchard-moss/20 hover:text-orchard-forest disabled:opacity-50"
                        title="Extract matter details from this LOI"
                      >
                        {extractingId === doc.id ? (
                          <Loader className="h-4 w-4 animate-spin" />
                        ) : (
                          <RefreshCw className="h-4 w-4" />
                        )}
                      </button>
                    </>
                  )}

                  <button
                    onClick={() => handleDelete(doc)}
                    disabled={isDeleting}
                    className={cn(
                      'rounded-lg p-2 transition-colors',
                      'text-orchard-sage hover:bg-red-50 hover:text-red-600',
                      'disabled:cursor-not-allowed disabled:opacity-50'
                    )}
                    title="Delete document"
                  >
                    {isDeleting ? (
                      <Loader className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
