'use client'

import { useState, useEffect, useCallback } from 'react'
import { useOrchard } from '@/context/OrchardContext'
import {
  documentsAPI,
  categoriesAPI,
  DocumentCategory,
  Document,
} from '@/lib/api'
import { UploadDropzone } from './UploadDropzone'
import { ProcessingStatus } from './ProcessingStatus'
import { X, FolderPlus, FileText, Loader, ChevronDown } from '@/components/ui/Icons'
import { cn } from '@/lib/utils'
import { useGooglePicker, extractDriveFolderId } from '@/hooks/useGooglePicker'

export function IngestPanel() {
  const {
    ingestPanelOpen,
    setIngestPanelOpen,
    selectedOrganisation,
    selectedMatter,
    documents,
    refreshDocuments,
  } = useOrchard()

  const [categories, setCategories] = useState<DocumentCategory[]>([])
  const [selectedCategory, setSelectedCategory] = useState<string>('')
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [isUploading, setIsUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  // Google Drive state
  const [driveError, setDriveError] = useState<string | null>(null)
  const [isFetchingFromDrive, setIsFetchingFromDrive] = useState(false)

  // Extract folder ID from the matter's document_storage_url if available.
  // If null, the picker will fall back to the generic Google Drive view.
  const folderId = extractDriveFolderId(selectedMatter?.documentStorageUrl)

  // Drive files come back here and are merged into the shared selectedFiles list
  const handleDriveFiles = useCallback((files: File[]) => {
    setIsFetchingFromDrive(false)
    setDriveError(null)
    setSelectedFiles(prev => [...prev, ...files])
  }, [])

  const { openPicker } = useGooglePicker({
    onFilesSelected: handleDriveFiles,
    onError: (err) => {
      setIsFetchingFromDrive(false)
      setDriveError(err)
    },
    folderId,  // passes folder ID when available, null triggers generic picker
  })

  const handleGoogleDriveClick = useCallback(() => {
    setDriveError(null)
    setIsFetchingFromDrive(true)
    openPicker()
  }, [openPicker])

  // Load categories on mount
  useEffect(() => {
    const loadCategories = async () => {
      try {
        const cats = await categoriesAPI.list()
        setCategories(cats)
        if (cats.length > 0) {
          setSelectedCategory(cats[0].code)
        }
      } catch (error) {
        console.error('Failed to load categories:', error)
      }
    }
    loadCategories()
  }, [])

  // Poll for document status updates while panel is open
  useEffect(() => {
    if (!ingestPanelOpen || !selectedOrganisation || !selectedMatter) return

    const hasProcessingDocs = documents.some(
      (d) => d.status === 'uploaded' ||
             d.status === 'processing' ||
             d.status === 'ragorch-processing' ||
             d.metadata?.loi_extraction?.status === 'extracting'
    )

    if (!hasProcessingDocs) return

    const interval = setInterval(() => {
      refreshDocuments()
    }, 3000)

    return () => clearInterval(interval)
  }, [ingestPanelOpen, selectedOrganisation, selectedMatter, documents, refreshDocuments])

  // Close on escape
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && ingestPanelOpen) {
        setIngestPanelOpen(false)
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [ingestPanelOpen, setIngestPanelOpen])

  const handleUpload = async () => {
    if (!selectedOrganisation || !selectedMatter || selectedFiles.length === 0) return
    if (!selectedCategory) {
      setUploadError('Please select a document category')
      return
    }

    setIsUploading(true)
    setUploadError(null)

    try {
      await documentsAPI.upload(selectedOrganisation.id, selectedMatter.id, {
        files: selectedFiles,
        categoryCode: selectedCategory,
      })
      setSelectedFiles([])
      await refreshDocuments()
    } catch (err: any) {
      setUploadError(err.response?.data?.error || 'Failed to upload documents')
    } finally {
      setIsUploading(false)
    }
  }

  const closePanel = () => {
    setIngestPanelOpen(false)
    setSelectedFiles([])
    setUploadError(null)
    setDriveError(null)
  }

  if (!selectedMatter) return null

  return (
    <>
      {/* Backdrop */}
      <div
        className={cn(
          'fixed inset-0 z-40 bg-black/30 transition-opacity duration-300',
          ingestPanelOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
        onClick={closePanel}
        aria-hidden="true"
      />

      {/* Panel */}
      <aside
        className={cn(
          'fixed right-0 top-0 z-50 flex h-full w-96 flex-col bg-orchard-parchment shadow-orchard-lg transition-transform duration-300 ease-out',
          ingestPanelOpen ? 'translate-x-0' : 'translate-x-full'
        )}
        aria-label="Document ingestion panel"
      >
        {/* Header */}
        <div className="flex h-16 items-center justify-between border-b border-orchard px-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orchard-moss/20">
              <FolderPlus className="h-5 w-5 text-orchard-forest" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-orchard-bark">Add Documents</h2>
              <p className="text-xs text-orchard-text-muted truncate max-w-[180px]">
                {selectedMatter.matterNumber}
              </p>
            </div>
          </div>
          <button
            onClick={closePanel}
            className="rounded-lg p-2 text-orchard-sage hover:bg-orchard-moss/20 hover:text-orchard-forest"
            aria-label="Close panel"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {/* Category Selection */}
          <div className="mb-4">
            <label className="mb-1.5 block text-xs font-medium text-orchard-text-muted">
              Document Category *
            </label>
            <div className="relative">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full appearance-none rounded-lg border border-orchard bg-white py-2.5 pl-3 pr-8 text-sm focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
              >
                {categories.map((cat) => (
                  <option key={cat.code} value={cat.code}>
                    {cat.displayName}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-orchard-sage" />
            </div>
          </div>



          {/* UploadDropzone — selectedFiles controlled from here */}
          <UploadDropzone
            selectedFiles={selectedFiles}
            onFilesSelected={setSelectedFiles}
            onGoogleDriveClick={handleGoogleDriveClick}
            isLoadingFromDrive={isFetchingFromDrive}
            disabled={isUploading}
          />

          {/* Drive folder hint — shown when matter has a linked folder */}
          {folderId && (
            <div className="mb-3 flex items-center gap-2 rounded-lg bg-orchard-cream border border-orchard px-3 py-2">
              <span className="text-xs text-orchard-text-muted">
                Google Drive button will open this matter's linked folder.
              </span>
            </div>
          )}

          {/* Upload error */}
          {uploadError && (
            <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {uploadError}
            </div>
          )}

          {/* Drive error */}
          {driveError && (
            <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {driveError}
            </div>
          )}

          {/* Upload Button */}
          {selectedFiles.length > 0 && (
            <button
              onClick={handleUpload}
              disabled={isUploading || !selectedCategory}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-orchard-forest px-4 py-2.5 text-sm font-medium text-white hover:bg-orchard-forest/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isUploading ? (
                <>
                  <Loader className="h-4 w-4 animate-spin" />
                  <span>Uploading...</span>
                </>
              ) : (
                <>
                  <FolderPlus className="h-4 w-4" />
                  <span>Upload {selectedFiles.length} file{selectedFiles.length !== 1 ? 's' : ''}</span>
                </>
              )}
            </button>
          )}

          {/* Existing Documents */}
          <div className="mt-6">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-orchard-text-muted">
              Documents in Matter ({documents.length})
            </h3>
            {documents.length === 0 ? (
              <p className="py-4 text-center text-sm text-orchard-text-muted">
                No documents yet
              </p>
            ) : (
              <ul className="space-y-1">
                {documents.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 border border-orchard"
                  >
                    <FileText className="h-4 w-4 flex-shrink-0 text-orchard-sage" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-orchard-bark">
                        {doc.title || doc.originalFilename}
                      </p>
                      <p className="text-xs text-orchard-text-muted">
                        {doc.categoryName || doc.categoryCode}
                      </p>
                    </div>
                    <ProcessingStatus
                      status={doc.status}
                      ragorch={doc.metadata?.ragorch}
                      loiExtraction={doc.metadata?.loi_extraction}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </aside>
    </>
  )
}