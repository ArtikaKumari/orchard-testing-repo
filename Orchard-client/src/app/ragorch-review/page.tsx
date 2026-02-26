'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { NavToggle } from '@/components/navigation/NavToggle'
import { Leaf, ArrowLeft, RefreshCw, FileText, ChevronLeft, ChevronRight } from '@/components/ui/Icons'
import { organisationsAPI, mattersAPI, documentsAPI, Organisation, Matter, Document, RagAsset } from '@/lib/api'

type PanelKind = 'image' | 'text' | 'json' | 'spans'

type PanelCategory = {
  id: string
  label: string
  kind: PanelKind
  assetType?: string
}

const CATEGORY_OPTIONS: PanelCategory[] = [
  { id: 'raster', label: 'Page Raster', kind: 'image', assetType: 'raster' },
  { id: 'markdown', label: 'Markdown', kind: 'text', assetType: 'markdown' },
  { id: 'span-data', label: 'Span Data', kind: 'spans', assetType: 'context-spans-page' },
  { id: 'vlm-text', label: 'VLM Text', kind: 'text', assetType: 'vlm-text' },
  { id: 'mechanical-text', label: 'Mechanical Text', kind: 'text', assetType: 'mechanical-text' },
  { id: 'vlm-fragments', label: 'VLM Fragments', kind: 'json', assetType: 'vlm-fragments' },
  { id: 'mechanical-fragments', label: 'Mechanical Fragments', kind: 'json', assetType: 'mechanical-fragments' },
  { id: 'thumbnail', label: 'Thumbnail', kind: 'image', assetType: 'thumbnail' },
  { id: 'page-json', label: 'Page JSON', kind: 'json', assetType: 'page-json' },
  { id: 'context-spans-page', label: 'Context Spans Page', kind: 'json', assetType: 'context-spans-page' },
]

type PanelState = {
  status: 'idle' | 'loading' | 'error' | 'ready'
  content: string
  error?: string
}

function getCategory(id: string) {
  return CATEGORY_OPTIONS.find((category) => category.id === id) || CATEGORY_OPTIONS[0]
}

function formatJson(raw: string) {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
}

function OutputPanel({
  title,
  categoryId,
  onCategoryChange,
  documentId,
  pageIndex,
  assetsByType,
}: {
  title: string
  categoryId: string
  onCategoryChange: (value: string) => void
  documentId: string | null
  pageIndex: number
  assetsByType: Map<string, Map<number, RagAsset>>
}) {
  const category = getCategory(categoryId)
  const [state, setState] = useState<PanelState>({ status: 'idle', content: '' })

  const asset = useMemo(() => {
    if (!category.assetType) return null
    return assetsByType.get(category.assetType)?.get(pageIndex) || null
  }, [assetsByType, category.assetType, pageIndex])

  const downloadUrl = useMemo(() => {
    if (!documentId || !asset) return null
    return documentsAPI.getAssetDownloadUrl(documentId, asset.id)
  }, [asset, documentId])

  useEffect(() => {
    let isActive = true
    const controller = new AbortController()

    const load = async () => {
      if (!documentId) {
        setState({ status: 'idle', content: '' })
        return
      }

      if (category.kind === 'image') {
        setState({ status: 'ready', content: '' })
        return
      }

      setState({ status: 'loading', content: '' })

      try {
        if (category.kind === 'spans') {
          if (downloadUrl) {
            const response = await fetch(downloadUrl, { signal: controller.signal })
            const text = await response.text()
            if (isActive) {
              setState({ status: 'ready', content: formatJson(text) })
            }
            return
          }

          const spans = await documentsAPI.getSpans(documentId, pageIndex + 1)
          if (isActive) {
            setState({ status: 'ready', content: JSON.stringify(spans, null, 2) })
          }
          return
        }

        if (!downloadUrl) {
          setState({ status: 'ready', content: 'No asset available for this page.' })
          return
        }

        const response = await fetch(downloadUrl, { signal: controller.signal })
        const text = await response.text()
        if (!isActive) return
        setState({
          status: 'ready',
          content: category.kind === 'json' ? formatJson(text) : text,
        })
      } catch (error) {
        if (!isActive) return
        setState({ status: 'error', content: '', error: (error as Error).message })
      }
    }

    load()
    return () => {
      isActive = false
      controller.abort()
    }
  }, [category.kind, documentId, downloadUrl, pageIndex])

  return (
    <div className="rounded-lg border border-orchard bg-white overflow-hidden flex flex-col">
      <div className="flex items-center justify-between gap-3 bg-orchard-parchment px-4 py-3 border-b border-orchard">
        <div className="text-sm font-medium text-orchard-bark">{title}</div>
        <select
          value={categoryId}
          onChange={(event) => onCategoryChange(event.target.value)}
          className="rounded border border-orchard bg-white px-2 py-1 text-xs text-orchard-bark focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
        >
          {CATEGORY_OPTIONS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex-1 min-h-[280px] max-h-[520px] overflow-auto p-4">
        {category.kind === 'image' ? (
          downloadUrl ? (
            <img src={downloadUrl} alt={`${category.label} page ${pageIndex + 1}`} className="w-full rounded border border-orchard" />
          ) : (
            <p className="text-sm text-orchard-text-muted">No asset available for this page.</p>
          )
        ) : state.status === 'loading' ? (
          <div className="flex items-center gap-2 text-sm text-orchard-text-muted">
            <RefreshCw className="h-4 w-4 animate-spin" />
            Loading output...
          </div>
        ) : state.status === 'error' ? (
          <p className="text-sm text-red-600">Failed to load output: {state.error}</p>
        ) : (
          <pre className="whitespace-pre-wrap text-xs text-orchard-bark">{state.content}</pre>
        )}
      </div>
    </div>
  )
}

export default function RagorchReviewPage() {
  const [organisations, setOrganisations] = useState<Organisation[]>([])
  const [matters, setMatters] = useState<Matter[]>([])
  const [documents, setDocuments] = useState<Document[]>([])
  const [assets, setAssets] = useState<RagAsset[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [selectedOrg, setSelectedOrg] = useState<string>('')
  const [selectedMatter, setSelectedMatter] = useState<string>('')
  const [selectedDocument, setSelectedDocument] = useState<string>('')
  const [pageIndex, setPageIndex] = useState(0)

  const [panelA, setPanelA] = useState('raster')
  const [panelB, setPanelB] = useState('markdown')
  const [panelC, setPanelC] = useState('span-data')

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      setError(null)
      try {
        const orgs = await organisationsAPI.list()
        setOrganisations(orgs)
      } catch (err) {
        console.error('Failed to load organisations:', err)
        setError('Failed to load organisations')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  useEffect(() => {
    if (!selectedOrg) {
      setMatters([])
      setSelectedMatter('')
      return
    }
    const load = async () => {
      setError(null)
      const data = await mattersAPI.list(selectedOrg)
      setMatters(data)
      setSelectedMatter('')
    }
    load()
  }, [selectedOrg])

  useEffect(() => {
    if (!selectedMatter) {
      setDocuments([])
      setSelectedDocument('')
      return
    }
    const load = async () => {
      setError(null)
      const data = await documentsAPI.list(selectedMatter)
      setDocuments(data)
      setSelectedDocument('')
    }
    load()
  }, [selectedMatter])

  useEffect(() => {
    if (!selectedDocument) {
      setAssets([])
      setPageIndex(0)
      return
    }
    const load = async () => {
      setError(null)
      const data = await documentsAPI.getAssets(selectedDocument)
      setAssets(data)
      setPageIndex(0)
    }
    load()
  }, [selectedDocument])

  const assetsByType = useMemo(() => {
    const map = new Map<string, Map<number, RagAsset>>()
    assets.forEach((asset) => {
      if (asset.pageIndex === null || asset.pageIndex === undefined) return
      const pageMap = map.get(asset.assetType) || new Map<number, RagAsset>()
      pageMap.set(asset.pageIndex, asset)
      map.set(asset.assetType, pageMap)
    })
    return map
  }, [assets])

  const maxPageIndex = useMemo(() => {
    const pageIndices = assets.map((asset) => asset.pageIndex).filter((value): value is number => value !== null && value !== undefined)
    if (pageIndices.length === 0) return 0
    return Math.max(...pageIndices)
  }, [assets])

  const totalPages = maxPageIndex + 1

  const canNavigate = selectedDocument && totalPages > 0

  return (
    <div className="flex min-h-screen flex-col bg-orchard-cream">
      <header className="sticky top-0 z-10 h-16 flex-shrink-0 border-b border-orchard bg-orchard-parchment px-6">
        <div className="flex h-full items-center justify-between">
          <div className="flex items-center gap-4">
            <NavToggle />
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orchard-forest text-white">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <h1 className="heading-serif text-lg leading-tight">RAGorch Review</h1>
                <p className="text-xs text-orchard-text-muted">
                  Compare per-page outputs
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

      <main className="flex-1 overflow-auto p-6">
        <div className="mx-auto max-w-6xl space-y-6">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
              {error}
            </div>
          )}

          <div className="rounded-lg border border-orchard bg-white p-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="block text-xs text-orchard-text-muted mb-1">Organisation</label>
                <select
                  value={selectedOrg}
                  onChange={(event) => setSelectedOrg(event.target.value)}
                  className="w-full rounded border border-orchard bg-orchard-parchment px-3 py-2 text-sm text-orchard-bark"
                >
                  <option value="">Select organisation</option>
                  {organisations.map((org) => (
                    <option key={org.id} value={org.id}>{org.displayName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-orchard-text-muted mb-1">Matter</label>
                <select
                  value={selectedMatter}
                  onChange={(event) => setSelectedMatter(event.target.value)}
                  className="w-full rounded border border-orchard bg-orchard-parchment px-3 py-2 text-sm text-orchard-bark"
                  disabled={!selectedOrg}
                >
                  <option value="">Select matter</option>
                  {matters.map((matter) => (
                    <option key={matter.id} value={matter.id}>{matter.matterNumber} · {matter.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-orchard-text-muted mb-1">Document</label>
                <select
                  value={selectedDocument}
                  onChange={(event) => setSelectedDocument(event.target.value)}
                  className="w-full rounded border border-orchard bg-orchard-parchment px-3 py-2 text-sm text-orchard-bark"
                  disabled={!selectedMatter}
                >
                  <option value="">Select document</option>
                  {documents.map((doc) => (
                    <option key={doc.id} value={doc.id}>{doc.title || doc.originalFilename}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-orchard bg-white px-4 py-3">
            <div className="flex items-center gap-3 text-sm text-orchard-text-muted">
              <Leaf className="h-4 w-4 text-orchard-sage" />
              {selectedDocument ? (
                <span>Page {pageIndex + 1} of {totalPages}</span>
              ) : (
                <span>Select a document to review outputs.</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPageIndex((prev) => Math.max(0, prev - 1))}
                disabled={!canNavigate || pageIndex === 0}
                className="flex items-center gap-1 rounded border border-orchard px-2 py-1 text-sm text-orchard-bark disabled:opacity-50"
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </button>
              <button
                onClick={() => setPageIndex((prev) => Math.min(maxPageIndex, prev + 1))}
                disabled={!canNavigate || pageIndex >= maxPageIndex}
                className="flex items-center gap-1 rounded border border-orchard px-2 py-1 text-sm text-orchard-bark disabled:opacity-50"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <RefreshCw className="h-6 w-6 animate-spin text-orchard-sage" />
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-3">
              <OutputPanel
                title="Output A"
                categoryId={panelA}
                onCategoryChange={setPanelA}
                documentId={selectedDocument || null}
                pageIndex={pageIndex}
                assetsByType={assetsByType}
              />
              <OutputPanel
                title="Output B"
                categoryId={panelB}
                onCategoryChange={setPanelB}
                documentId={selectedDocument || null}
                pageIndex={pageIndex}
                assetsByType={assetsByType}
              />
              <OutputPanel
                title="Output C"
                categoryId={panelC}
                onCategoryChange={setPanelC}
                documentId={selectedDocument || null}
                pageIndex={pageIndex}
                assetsByType={assetsByType}
              />
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
