'use client'

import { useState, useCallback, useId } from 'react'
import { Upload, FileText, X } from '@/components/ui/Icons'
import { cn } from '@/lib/utils'

interface UploadDropzoneProps {
  onFilesSelected: (files: File[]) => void
  disabled?: boolean
}

export function UploadDropzone({ onFilesSelected, disabled }: UploadDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false)
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const inputId = useId()

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    if (!disabled) {
      setIsDragging(true)
    }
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
        const newFiles = [...selectedFiles, ...files]
        setSelectedFiles(newFiles)
        onFilesSelected(newFiles)
      }
    },
    [disabled, onFilesSelected, selectedFiles]
  )

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files || [])
      if (files.length > 0) {
        const newFiles = [...selectedFiles, ...files]
        setSelectedFiles(newFiles)
        onFilesSelected(newFiles)
      }
      // Reset input so same file can be selected again
      e.target.value = ''
    },
    [onFilesSelected, selectedFiles]
  )

  const removeFile = useCallback(
    (index: number) => {
      const newFiles = selectedFiles.filter((_, i) => i !== index)
      setSelectedFiles(newFiles)
      onFilesSelected(newFiles)
    },
    [selectedFiles, onFilesSelected]
  )

  const clearAll = useCallback(() => {
    setSelectedFiles([])
    onFilesSelected([])
  }, [onFilesSelected])

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  return (
    <div className="space-y-3">
      {/* Dropzone - using label for native click-to-browse */}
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

      {/* Selected Files List */}
      {selectedFiles.length > 0 && (
        <div className="rounded-lg border border-orchard bg-white">
          <div className="flex items-center justify-between border-b border-orchard px-3 py-2">
            <span className="text-xs font-medium text-orchard-text-muted">
              {selectedFiles.length} file{selectedFiles.length !== 1 ? 's' : ''} selected
            </span>
            <button
              onClick={(e) => {
                e.stopPropagation()
                clearAll()
              }}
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
                  <p className="truncate text-sm text-orchard-bark">
                    {file.name}
                  </p>
                  <p className="text-xs text-orchard-text-muted">
                    {formatFileSize(file.size)}
                  </p>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    removeFile(index)
                  }}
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
