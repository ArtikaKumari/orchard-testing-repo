'use client'

import { GlobalWorkerOptions } from 'pdfjs-dist'

let isWorkerConfigured = false

const DEFAULT_WORKER_SRC = '/pdf.worker.min.js'

// CDN URLs for PDF.js resources
// Using the same version as the installed package (4.4.168) to ensure compatibility
const PDFJS_VERSION = '4.4.168'
export const PDF_WORKER_URL = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/pdf.worker.min.mjs`
export const PDF_CMAP_URL = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/cmaps/`
export const PDF_STANDARD_FONT_DATA_URL = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/standard_fonts/`

export function ensurePdfWorker() {
  if (isWorkerConfigured) {
    return
  }

  try {
    // Prefer local worker if available, otherwise fallback to CDN
    const workerSrc = process.env.NEXT_PUBLIC_PDF_WORKER_URL || DEFAULT_WORKER_SRC
    if (typeof window !== 'undefined') {
      GlobalWorkerOptions.workerSrc = workerSrc
      isWorkerConfigured = true
    }
  } catch (error) {
    console.error('Failed to configure PDF.js worker', error)
  }
}
