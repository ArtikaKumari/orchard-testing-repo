'use client'

import { useState, useCallback, useId } from 'react'
import { Upload, FileText, X } from '@/components/ui/Icons'
import { cn } from '@/lib/utils'

interface UploadDropzoneProps {
  selectedFiles: File[]
  onFilesSelected: (files: File[]) => void
  onGoogleDriveClick?: () => void
  isLoadingFromDrive?: boolean
  disabled?: boolean
}

function GoogleDriveIcon() {
  return (
    <svg viewBox="0 0 87.3 78" className="h-4 w-4" aria-hidden="true">
      <path d="M6.6 66.85l3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3L27.5 53H0c0 1.55.4 3.1 1.2 4.5z" fill="#0066DA" />
      <path d="M43.65 25L29.9 1.2C28.55 2 27.4 3.1 26.6 4.5L1.2 48.5C.4 49.9 0 51.45 0 53h27.5z" fill="#00AC47" />
      <path d="M73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5H59.8l5.9 11.5z" fill="#EA4335" />
      <path d="M43.65 25L57.4 1.2C56.05.4 54.5 0 52.95 0H34.35c-1.55 0-3.1.45-4.45 1.2z" fill="#00832D" />
      <path d="M59.8 53H27.5L13.75 76.8c1.35.8 2.9 1.2 4.45 1.2h50.9c1.55 0 3.1-.4 4.45-1.2z" fill="#2684FC" />
      <path d="M73.4 26.5L60.7 4.5c-.8-1.4-1.95-2.5-3.3-3.3L43.65 25 59.8 53h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#FFBA00" />
    </svg>
  )
}

export function UploadDropzone({
  selectedFiles,
  onFilesSelected,
  onGoogleDriveClick,
  isLoadingFromDrive,
  disabled,
}: UploadDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false)
  const inputId = useId()

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    if (!disabled) setIsDragging(true)
  }, [disabled])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setIsDragging(false)
      if (disabled) return
      const files = Array.from(e.dataTransfer.files).filter(
        (file) => file.type === 'application/pdf'
      )
      if (files.length > 0) {
        onFilesSelected([...selectedFiles, ...files])
      }
    },
    [disabled, onFilesSelected, selectedFiles]
  )

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files || [])
      if (files.length > 0) {
        onFilesSelected([...selectedFiles, ...files])
      }
      e.target.value = ''
    },
    [onFilesSelected, selectedFiles]
  )

  const removeFile = useCallback(
    (index: number) => {
      onFilesSelected(selectedFiles.filter((_, i) => i !== index))
    },
    [selectedFiles, onFilesSelected]
  )

  const clearAll = useCallback(() => {
    onFilesSelected([])
  }, [onFilesSelected])

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  return (
    <div className="space-y-3">
      {/* Local file dropzone */}
      <label
        htmlFor={inputId}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          'relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 transition-colors cursor-pointer',
          isDragging
            ? 'border-orchard-forest bg-orchard-moss/10'
            : 'border-orchard-sage/50 hover:border-orchard-sage hover:bg-orchard-cream/50',
          disabled && 'opacity-50 cursor-not-allowed pointer-events-none'
        )}
      >
        <input
          id={inputId}
          type="file"
          accept=".pdf,application/pdf"
          multiple
          onChange={handleFileInput}
          className="sr-only"
          disabled={disabled}
        />
        <Upload
          className={cn(
            'h-10 w-10 mb-3 pointer-events-none',
            isDragging ? 'text-orchard-forest' : 'text-orchard-sage'
          )}
        />
        <p className="text-sm font-medium text-orchard-bark pointer-events-none">
          {isDragging ? 'Drop files here' : 'Drag & drop PDF files'}
        </p>
        <p className="mt-1 text-xs text-orchard-text-muted pointer-events-none">
          or click to browse
        </p>
      </label>

      {/* Google Drive button */}
      {onGoogleDriveClick && (
        <button
          type="button"
          onClick={onGoogleDriveClick}
          disabled={disabled || isLoadingFromDrive}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-orchard-sage/50 px-4 py-3 text-sm text-orchard-bark hover:border-orchard-sage hover:bg-orchard-cream/50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <GoogleDriveIcon />
          {isLoadingFromDrive ? 'Opening Drive...' : 'Select from Google Drive'}
        </button>
      )}

      {/* Selected files list — driven by parent state, shows both local and Drive files */}
      {selectedFiles.length > 0 && (
        <div className="rounded-lg border border-orchard bg-white">
          <div className="flex items-center justify-between border-b border-orchard px-3 py-2">
            <span className="text-xs font-medium text-orchard-text-muted">
              {selectedFiles.length} file{selectedFiles.length !== 1 ? 's' : ''} selected
            </span>
            <button
              onClick={(e) => { e.stopPropagation(); clearAll() }}
              className="text-xs text-orchard-sage hover:text-orchard-forest"
            >
              Clear all
            </button>
          </div>
          <ul className="max-h-40 overflow-y-auto divide-y divide-orchard">
            {selectedFiles.map((file, index) => (
              <li
                key={`${file.name}-${index}`}
                className="flex items-center gap-2 px-3 py-2"
              >
                <FileText className="h-4 w-4 flex-shrink-0 text-orchard-sage" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-orchard-bark">{file.name}</p>
                  <p className="text-xs text-orchard-text-muted">{formatFileSize(file.size)}</p>
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); removeFile(index) }}
                  className="rounded p-1 text-orchard-sage hover:bg-orchard-cream hover:text-orchard-forest"
                >
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}