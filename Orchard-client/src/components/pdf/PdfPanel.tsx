'use client'

import { useMemo, useCallback } from 'react'
import { useOrchard } from '@/context/OrchardContext'
import { documentsAPI } from '@/lib/api'
import { PdfViewer } from './PdfViewer'
import { FileText, X, ChevronDown } from '@/components/ui/Icons'

export function PdfPanel() {
  const {
    documents,
    selectedDocumentId,
    setSelectedDocumentId,
    highlightedPage,
    highlightedSpans,
    setPdfPanelVisible,
  } = useOrchard()

  // Get processed documents for the dropdown
  const processedDocuments = useMemo(() => {
    return documents.filter((doc) => doc.status === 'ragorch-complete')
  }, [documents])

  // Get URL for current document
  const pdfUrl = useMemo(() => {
    if (!selectedDocumentId) return null
    return documentsAPI.getPdfUrl(selectedDocumentId)
  }, [selectedDocumentId])

  // Get current document details
  const currentDocument = useMemo(() => {
    return processedDocuments.find((d) => d.id === selectedDocumentId)
  }, [processedDocuments, selectedDocumentId])

  const handleDocumentChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      const docId = e.target.value
      if (docId) {
        setSelectedDocumentId(docId)
      }
    },
    [setSelectedDocumentId]
  )

  // No documents state
  if (processedDocuments.length === 0) {
    return (
      <div className="flex h-full flex-col bg-orchard-parchment">
        <PanelHeader onClose={() => setPdfPanelVisible(false)} />
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-orchard-cream text-orchard-sage">
            <FileText className="h-7 w-7" />
          </div>
          <h3 className="heading-serif text-lg mb-2">No Documents</h3>
          <p className="text-sm text-orchard-text-muted max-w-xs">
            This matter doesn&apos;t have any processed documents yet. Documents will appear here once they&apos;ve been uploaded and processed.
          </p>
        </div>
      </div>
    )
  }

  // No document selected - prompt to select
  if (!selectedDocumentId || !pdfUrl) {
    return (
      <div className="flex h-full flex-col bg-orchard-parchment">
        <PanelHeader onClose={() => setPdfPanelVisible(false)}>
          <DocumentSelector
            documents={processedDocuments}
            selectedId={selectedDocumentId}
            onChange={handleDocumentChange}
          />
        </PanelHeader>
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-orchard-moss/20 text-orchard-forest">
            <FileText className="h-7 w-7" />
          </div>
          <h3 className="heading-serif text-lg mb-2">Select a Document</h3>
          <p className="text-sm text-orchard-text-muted max-w-xs">
            Choose a document from the dropdown above to view it here. Click on citations in the chat to jump to specific pages.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col bg-orchard-parchment">
      <PanelHeader onClose={() => setPdfPanelVisible(false)}>
        <DocumentSelector
          documents={processedDocuments}
          selectedId={selectedDocumentId}
          onChange={handleDocumentChange}
        />
      </PanelHeader>
      <div className="flex-1 overflow-hidden">
        <PdfViewer
          key={pdfUrl}
          pdfUrl={pdfUrl}
          documentId={selectedDocumentId}
          title={currentDocument?.title || currentDocument?.originalFilename}
          initialPage={highlightedPage || 1}
          highlightedSpans={highlightedSpans}
        />
      </div>
    </div>
  )
}

// Panel header with close button
function PanelHeader({
  children,
  onClose,
}: {
  children?: React.ReactNode
  onClose: () => void
}) {
  return (
    <header className="flex items-center justify-between border-b border-orchard bg-white px-4 py-3">
      <div className="flex-1 min-w-0">{children}</div>
      <button
        onClick={onClose}
        className="ml-2 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-orchard-text-muted hover:bg-orchard-cream hover:text-orchard-bark transition-colors"
        title="Close panel"
      >
        <X className="h-4 w-4" />
      </button>
    </header>
  )
}

// Document selector dropdown
function DocumentSelector({
  documents,
  selectedId,
  onChange,
}: {
  documents: Array<{ id: string; title: string; originalFilename: string }>
  selectedId: string | null
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void
}) {
  return (
    <div className="relative">
      <select
        value={selectedId || ''}
        onChange={onChange}
        className="w-full appearance-none rounded-lg border border-orchard bg-orchard-parchment py-2 pl-3 pr-8 text-sm text-orchard-bark focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage truncate"
      >
        <option value="">Select document...</option>
        {documents.map((doc) => (
          <option key={doc.id} value={doc.id}>
            {doc.title || doc.originalFilename}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-orchard-sage" />
    </div>
  )
}





