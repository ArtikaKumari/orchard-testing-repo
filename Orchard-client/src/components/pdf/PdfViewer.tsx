'use client'

import { useCallback, useEffect, useRef, useState, memo } from 'react'
import * as pdfjs from 'pdfjs-dist'
import { ensurePdfWorker, PDF_CMAP_URL, PDF_STANDARD_FONT_DATA_URL } from '@/lib/setupPdfjs'
import { ZoomIn, ZoomOut, Loader, ExternalLink } from '@/components/ui/Icons'
import { documentsAPI, DocumentSpan } from '@/lib/api'

interface PdfViewerProps {
  pdfUrl: string
  documentId?: string
  title?: string
  initialPage?: number
  highlightedSpans?: string[]
}

interface PageDimension {
  width: number
  height: number
}

const MIN_ZOOM = 0.5
const MAX_ZOOM = 3
const ZOOM_STEP = 0.25
const PAGE_GAP = 16 // Gap between pages in pixels

// Highlight color (semi-transparent yellow)
const HIGHLIGHT_COLOR = 'rgba(255, 230, 0, 0.4)'

// Individual page component with lazy rendering
interface PdfPageProps {
  pdfDoc: pdfjs.PDFDocumentProxy
  pageNumber: number
  dimension: PageDimension
  zoom: number
  containerWidth: number
  isVisible: boolean
  highlightedSpans: string[]
  documentId?: string
  pageRef: (el: HTMLDivElement | null) => void
}

const PdfPage = memo(function PdfPage({
  pdfDoc,
  pageNumber,
  dimension,
  zoom,
  containerWidth,
  isVisible,
  highlightedSpans,
  documentId,
  pageRef,
}: PdfPageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const highlightCanvasRef = useRef<HTMLCanvasElement>(null)
  const textLayerRef = useRef<HTMLDivElement>(null)
  const [isRendered, setIsRendered] = useState(false)
  const [renderScale, setRenderScale] = useState(1)
  const [pageSpans, setPageSpans] = useState<DocumentSpan[]>([])
  const spansCacheRef = useRef<{ documentId: string; pageNumber: number; spans: DocumentSpan[] } | null>(null)
  const lastRenderedScaleRef = useRef<number>(0)

  // Calculate scaled dimensions
  const baseScale = (containerWidth - 32) / dimension.width
  const scale = baseScale * zoom
  const scaledWidth = dimension.width * scale
  const scaledHeight = dimension.height * scale

  // Render page when it becomes visible
  useEffect(() => {
    if (!isVisible || isRendered || !canvasRef.current) return

    let cancelled = false

    const renderPage = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber)
        if (cancelled) return

        const canvas = canvasRef.current!
        const context = canvas.getContext('2d')!

        const scaledViewport = page.getViewport({ scale })

        canvas.height = scaledViewport.height
        canvas.width = scaledViewport.width

        await page.render({
          canvasContext: context,
          viewport: scaledViewport,
        }).promise

        if (cancelled) return

        // Render native text layer for selectable text
        if (textLayerRef.current) {
          // Clear previous text layer content
          textLayerRef.current.innerHTML = ''
          
          const textContent = await page.getTextContent()
          if (cancelled) return

          // Use PDF.js TextLayer class
          const textLayer = new pdfjs.TextLayer({
            textContentSource: textContent,
            container: textLayerRef.current,
            viewport: scaledViewport,
          })
          await textLayer.render()
        }

        // Size the highlight overlay canvas
        if (highlightCanvasRef.current) {
          highlightCanvasRef.current.height = scaledViewport.height
          highlightCanvasRef.current.width = scaledViewport.width
        }

        setRenderScale(scale)
        lastRenderedScaleRef.current = scale
        setIsRendered(true)
      } catch (err) {
        console.error(`Failed to render page ${pageNumber}:`, err)
      }
    }

    renderPage()
    return () => { cancelled = true }
  }, [isVisible, isRendered, pdfDoc, pageNumber, scale])

  // Re-render when zoom changes (only if already rendered)
  useEffect(() => {
    if (!isRendered || !canvasRef.current) return

    // Skip if we already rendered at this scale — prevents the redundant
    // re-render on the isRendered transition from clearing the highlight canvas
    if (scale === lastRenderedScaleRef.current) return

    let cancelled = false

    const rerenderPage = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber)
        if (cancelled) return

        const canvas = canvasRef.current!
        const context = canvas.getContext('2d')!

        const scaledViewport = page.getViewport({ scale })

        canvas.height = scaledViewport.height
        canvas.width = scaledViewport.width

        await page.render({
          canvasContext: context,
          viewport: scaledViewport,
        }).promise

        if (cancelled) return

        // Re-render native text layer at new scale
        if (textLayerRef.current) {
          textLayerRef.current.innerHTML = ''
          
          const textContent = await page.getTextContent()
          if (cancelled) return

          const textLayer = new pdfjs.TextLayer({
            textContentSource: textContent,
            container: textLayerRef.current,
            viewport: scaledViewport,
          })
          await textLayer.render()
        }

        if (highlightCanvasRef.current) {
          highlightCanvasRef.current.height = scaledViewport.height
          highlightCanvasRef.current.width = scaledViewport.width
        }

        lastRenderedScaleRef.current = scale
        setRenderScale(scale)
      } catch (err) {
        console.error(`Failed to re-render page ${pageNumber}:`, err)
      }
    }

    rerenderPage()
    return () => { cancelled = true }
  }, [zoom, scale, isRendered, pdfDoc, pageNumber])

  // Fetch spans for this page when highlights are needed
  useEffect(() => {
    if (!documentId || highlightedSpans.length === 0) {
      setPageSpans([])
      return
    }

    // Check cache to avoid refetching
    if (
      spansCacheRef.current?.documentId === documentId &&
      spansCacheRef.current?.pageNumber === pageNumber
    ) {
      setPageSpans(spansCacheRef.current.spans)
      return
    }

    let cancelled = false

    const fetchSpans = async () => {
      try {
        const spans = await documentsAPI.getSpans(documentId, pageNumber)
        if (cancelled) return
        
        spansCacheRef.current = { documentId, pageNumber, spans }
        setPageSpans(spans)
      } catch (err) {
        console.error(`Failed to fetch spans for page ${pageNumber}:`, err)
        setPageSpans([])
      }
    }

    fetchSpans()
    return () => { cancelled = true }
  }, [documentId, pageNumber, highlightedSpans])

  // Draw highlights
  useEffect(() => {
    const highlightCanvas = highlightCanvasRef.current
    if (!highlightCanvas || !isRendered) return

    const ctx = highlightCanvas.getContext('2d')
    if (!ctx) return

    // Clear previous highlights
    ctx.clearRect(0, 0, highlightCanvas.width, highlightCanvas.height)

    // No spans to highlight
    if (highlightedSpans.length === 0 || pageSpans.length === 0) return

    // Find spans that match the highlighted span IDs
    const spansToHighlight = pageSpans.filter((span) =>
      highlightedSpans.includes(span.spanId)
    )

    if (spansToHighlight.length === 0) return

    // Draw highlight rectangles
    ctx.fillStyle = HIGHLIGHT_COLOR

    for (const span of spansToHighlight) {
      if (!span.bbox) continue

      // The bbox coordinates are in PDF points (72 DPI), relative to the page
      // We need to scale them by the current render scale
      const { x, y, width, height } = span.bbox

      // Scale coordinates to match the current canvas size
      const scaledX = x * renderScale
      const scaledY = y * renderScale
      const scaledWidth = width * renderScale
      const scaledHeight = height * renderScale

      // Draw with rounded corners for a nicer look
      const radius = Math.min(4, scaledHeight / 4)
      ctx.beginPath()
      ctx.roundRect(scaledX, scaledY, scaledWidth, scaledHeight, radius)
      ctx.fill()
    }
  }, [isRendered, highlightedSpans, pageNumber, renderScale, pageSpans])

  return (
    <div
      ref={pageRef}
      data-page={pageNumber}
      className="flex justify-center"
      style={{ minHeight: scaledHeight }}
    >
      {isVisible || isRendered ? (
        <div className="relative">
          {/* Layer 1: Canvas - Visual PDF render */}
          <canvas
            ref={canvasRef}
            className="shadow-orchard-lg rounded bg-white"
            style={{ width: scaledWidth, height: scaledHeight }}
          />
          
          {/* Layer 2: Native text layer - selectable text from PDF.js */}
          <div
            ref={textLayerRef}
            className="textLayer absolute inset-0 rounded"
            style={{
              width: scaledWidth,
              height: scaledHeight,
              '--scale-factor': scale,
            } as React.CSSProperties}
          />
          
          {/* Layer 3: Highlight canvas - citation highlights (on top, no pointer events) */}
          <canvas
            ref={highlightCanvasRef}
            className="absolute inset-0 pointer-events-none"
            style={{ mixBlendMode: 'multiply' }}
          />
        </div>
      ) : (
        // Placeholder with correct dimensions
        <div
          className="shadow-orchard-lg rounded bg-white flex items-center justify-center"
          style={{ width: scaledWidth, height: scaledHeight }}
        >
          <Loader className="h-6 w-6 animate-spin text-orchard-sage/30" />
        </div>
      )}
    </div>
  )
})

export function PdfViewer({
  pdfUrl,
  documentId,
  title,
  initialPage = 1,
  highlightedSpans = [],
}: PdfViewerProps) {
  const [pdfDoc, setPdfDoc] = useState<pdfjs.PDFDocumentProxy | null>(null)
  const [totalPages, setTotalPages] = useState(0)
  const [pageDimensions, setPageDimensions] = useState<PageDimension[]>([])
  const [zoom, setZoom] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [containerWidth, setContainerWidth] = useState(800)
  const [visiblePages, setVisiblePages] = useState<Set<number>>(new Set([1, 2, 3])) // Start with first few pages visible
  const [currentVisiblePage, setCurrentVisiblePage] = useState(1)
  const [pageInputValue, setPageInputValue] = useState('1')

  const containerRef = useRef<HTMLDivElement>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map())
  const observerRef = useRef<IntersectionObserver | null>(null)

  // Initialize PDF.js worker
  useEffect(() => {
    ensurePdfWorker()
  }, [])

  // Load PDF document and calculate all page dimensions upfront
  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setError(null)

    const loadPdf = async () => {
      try {
        const loadingTask = pdfjs.getDocument({
          url: pdfUrl,
          cMapUrl: PDF_CMAP_URL,
          cMapPacked: true,
          standardFontDataUrl: PDF_STANDARD_FONT_DATA_URL,
        })
        const pdf = await loadingTask.promise

        if (cancelled) return

        // Calculate dimensions for all pages (fast - just viewport queries)
        const dimensions: PageDimension[] = []
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i)
          const viewport = page.getViewport({ scale: 1 })
          dimensions.push({ width: viewport.width, height: viewport.height })
        }

        if (cancelled) return

        setPdfDoc(pdf)
        setTotalPages(pdf.numPages)
        setPageDimensions(dimensions)
        setIsLoading(false)
      } catch (err) {
        if (cancelled) return
        console.error('Failed to load PDF:', err)
        setError('Failed to load PDF document')
        setIsLoading(false)
      }
    }

    loadPdf()
    return () => { cancelled = true }
  }, [pdfUrl])

  // Track container width for responsive scaling
  useEffect(() => {
    if (!containerRef.current) return

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width)
      }
    })

    resizeObserver.observe(containerRef.current)
    setContainerWidth(containerRef.current.clientWidth)

    return () => resizeObserver.disconnect()
  }, [])

  // Set up Intersection Observer for lazy loading (runs once when scrollContainer is ready)
  useEffect(() => {
    if (!scrollContainerRef.current || !pageDimensions.length) return

    // Create observer that adds pages to visible set when they enter viewport
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const pageNum = Number(entry.target.getAttribute('data-page'))
          if (entry.isIntersecting) {
            // Use functional update to avoid stale closure issues
            setVisiblePages((prev) => {
              if (prev.has(pageNum)) return prev
              const next = new Set(prev)
              next.add(pageNum)
              return next
            })
          }
        })
      },
      {
        root: scrollContainerRef.current,
        rootMargin: '200px 0px', // Pre-load pages 200px before visible
        threshold: 0,
      }
    )

    observerRef.current = observer

    // Observe all page elements
    pageRefs.current.forEach((el) => {
      observer.observe(el)
    })

    return () => {
      observer.disconnect()
    }
  }, [pageDimensions]) // Only re-run when page dimensions change (i.e., when PDF loads)

  // Track scroll position to update current page indicator
  useEffect(() => {
    const scrollContainer = scrollContainerRef.current
    if (!scrollContainer) return

    const handleScroll = () => {
      const containerRect = scrollContainer.getBoundingClientRect()
      let topPage = 1

      pageRefs.current.forEach((el, pageNum) => {
        const rect = el.getBoundingClientRect()
        // Page is visible if its top is at or above the container top + some threshold
        if (rect.top <= containerRect.top + 100 && rect.bottom > containerRect.top) {
          topPage = Math.max(topPage, pageNum)
        }
        // Or if it's the first page that starts in the visible area
        if (rect.top >= containerRect.top && rect.top < containerRect.bottom) {
          if (pageNum < topPage || topPage === 1) {
            topPage = pageNum
          }
        }
      })

      if (topPage !== currentVisiblePage) {
        setCurrentVisiblePage(topPage)
        setPageInputValue(String(topPage))
      }
    }

    scrollContainer.addEventListener('scroll', handleScroll, { passive: true })
    return () => scrollContainer.removeEventListener('scroll', handleScroll)
  }, [currentVisiblePage])

  // Scroll to initial page after load
  useEffect(() => {
    if (!isLoading && initialPage > 1 && pageRefs.current.has(initialPage)) {
      setTimeout(() => {
        scrollToPage(initialPage)
      }, 100)
    }
  }, [isLoading, initialPage])

  // Listen for pdf-navigate events from citations
  useEffect(() => {
    const handleNavigate = async (event: Event) => {
      const detail = (event as CustomEvent).detail
      if (!detail?.page) return

      // Only respond if this is the correct document or no document specified
      if (detail.documentId && detail.documentId !== documentId) return

      const targetPage = Math.min(Math.max(1, detail.page), totalPages || 1)

      scrollToPage(targetPage)
    }

    window.addEventListener('pdf-navigate', handleNavigate)
    return () => window.removeEventListener('pdf-navigate', handleNavigate)
  }, [documentId, totalPages])

  // Scroll to a specific page
  const scrollToPage = useCallback((pageNum: number) => {
    const pageEl = pageRefs.current.get(pageNum)
    if (pageEl) {
      pageEl.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [])

  // Page ref setter - just stores the ref, observer setup handles observation
  const setPageRef = useCallback((pageNum: number) => (el: HTMLDivElement | null) => {
    if (el) {
      pageRefs.current.set(pageNum, el)
    } else {
      pageRefs.current.delete(pageNum)
    }
  }, [])

  const zoomIn = useCallback(() => {
    setZoom((z) => Math.min(MAX_ZOOM, z + ZOOM_STEP))
  }, [])

  const zoomOut = useCallback(() => {
    setZoom((z) => Math.max(MIN_ZOOM, z - ZOOM_STEP))
  }, [])

  const openInNewTab = useCallback(() => {
    window.open(pdfUrl, '_blank')
  }, [pdfUrl])

  const handlePageInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setPageInputValue(e.target.value)
  }, [])

  const handlePageInputSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault()
    const pageNum = parseInt(pageInputValue, 10)
    if (!isNaN(pageNum) && pageNum >= 1 && pageNum <= totalPages) {
      scrollToPage(pageNum)
    } else {
      // Reset to current page if invalid
      setPageInputValue(String(currentVisiblePage))
    }
  }, [pageInputValue, totalPages, scrollToPage, currentVisiblePage])

  const handlePageInputBlur = useCallback(() => {
    const pageNum = parseInt(pageInputValue, 10)
    if (isNaN(pageNum) || pageNum < 1 || pageNum > totalPages) {
      setPageInputValue(String(currentVisiblePage))
    }
  }, [pageInputValue, totalPages, currentVisiblePage])

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <div className="text-red-600 mb-2">{error}</div>
        <button
          onClick={openInNewTab}
          className="text-sm text-orchard-forest underline hover:text-orchard-sage"
        >
          Try opening in new tab
        </button>
      </div>
    )
  }

  return (
    <div ref={containerRef} className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex items-center justify-between border-b border-orchard bg-white px-3 py-2">
        {/* Page navigation - Go to page input */}
        <form onSubmit={handlePageInputSubmit} className="flex items-center gap-1">
          <label htmlFor="page-input" className="text-sm text-orchard-text-muted">
            Page
          </label>
          <input
            id="page-input"
            type="text"
            value={pageInputValue}
            onChange={handlePageInputChange}
            onBlur={handlePageInputBlur}
            className="w-12 rounded border border-orchard bg-orchard-parchment px-2 py-1 text-center text-sm text-orchard-bark focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
            disabled={isLoading}
          />
          <span className="text-sm text-orchard-text-muted">
            / {isLoading ? '...' : totalPages}
          </span>
        </form>

        {/* Zoom controls */}
        <div className="flex items-center gap-1">
          <button
            onClick={zoomOut}
            disabled={zoom <= MIN_ZOOM}
            className="flex h-8 w-8 items-center justify-center rounded text-orchard-bark hover:bg-orchard-cream disabled:opacity-40"
            title="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="text-xs text-orchard-text-muted min-w-[3rem] text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={zoomIn}
            disabled={zoom >= MAX_ZOOM}
            className="flex h-8 w-8 items-center justify-center rounded text-orchard-bark hover:bg-orchard-cream disabled:opacity-40"
            title="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <div className="mx-1 h-4 w-px bg-orchard-border" />
          <button
            onClick={openInNewTab}
            className="flex h-8 w-8 items-center justify-center rounded text-orchard-bark hover:bg-orchard-cream"
            title="Open in new tab"
          >
            <ExternalLink className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable PDF pages container */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-auto bg-orchard-cream/50 p-4"
      >
        {isLoading ? (
          <div className="flex h-full items-center justify-center">
            <Loader className="h-6 w-6 animate-spin text-orchard-sage" />
          </div>
        ) : (
          <div className="flex flex-col items-center" style={{ gap: PAGE_GAP }}>
            {pdfDoc && pageDimensions.map((dimension, index) => {
              const pageNumber = index + 1
              return (
                <PdfPage
                  key={pageNumber}
                  pdfDoc={pdfDoc}
                  pageNumber={pageNumber}
                  dimension={dimension}
                  zoom={zoom}
                  containerWidth={containerWidth}
                  isVisible={visiblePages.has(pageNumber)}
                  highlightedSpans={highlightedSpans}
                  documentId={documentId}
                  pageRef={setPageRef(pageNumber)}
                />
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
