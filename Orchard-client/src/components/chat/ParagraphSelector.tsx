'use client'

import { memo, useCallback, useState } from 'react'
import { CitedBlock } from '@/lib/api/types'
import { reportsAPI } from '@/lib/api/report-apis'
import { CitationChip } from './CitationChip'

interface ParagraphSelectorProps {
  citedBlocks: CitedBlock[]
  reportSectionCode: string
  sectionDisplayName: string
  matterId: string
}

const ParagraphSelector = memo(function ParagraphSelector({
  citedBlocks,
  reportSectionCode,
  sectionDisplayName,
  matterId,
}: ParagraphSelectorProps) {
  const [selected, setSelected] = useState<boolean[]>(() =>
    citedBlocks.map(() => true)
  )
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showConflict, setShowConflict] = useState(false)

  const selectedCount = selected.filter(Boolean).length

  const toggleParagraph = useCallback((index: number) => {
    setSelected((prev) => {
      const next = [...prev]
      next[index] = !next[index]
      return next
    })
  }, [])

  const toggleAll = useCallback(() => {
    const allSelected = selected.every(Boolean)
    setSelected(citedBlocks.map(() => !allSelected))
  }, [selected, citedBlocks])

  const buildPayload = useCallback(
    (existingProse?: string) => {
      const selectedBlocks = citedBlocks.filter((_, i) => selected[i])
      const newProse = selectedBlocks.map((b) => b.text).join('\n\n')
      const citations = selectedBlocks.map((b) => b.citations || [])
      return {
        prose: existingProse ? `${existingProse}\n\n${newProse}` : newProse,
        citations,
      }
    },
    [citedBlocks, selected]
  )

  const handleSend = useCallback(
    async (mode: 'replace' | 'append' = 'replace') => {
      setSending(true)
      setError(null)
      setShowConflict(false)

      try {
        const reports = await reportsAPI.listByMatter(matterId)
        if (reports.length === 0) {
          setError('No report found for this matter. Create a report first.')
          setSending(false)
          return
        }

        const report = await reportsAPI.get(reports[0].id)
        const section = report.sections?.find(
          (s) => s.code === reportSectionCode
        )

        if (!section) {
          setError(
            `Report section "${reportSectionCode}" not found in the current template.`
          )
          setSending(false)
          return
        }

        // Check for existing prose (conflict) -- only on first attempt
        if (mode === 'replace' && section.prose && !showConflict) {
          setShowConflict(true)
          setSending(false)
          return
        }

        const existingProse = mode === 'append' ? (section.prose || '') : undefined
        const { prose, citations } = buildPayload(existingProse)

        await reportsAPI.updateSection(report.id, section.id, {
          prose,
          proseGeneratedAt: new Date().toISOString(),
          metadata: { citations, source: 'sheldon' },
        })

        setSent(true)
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to send to report')
      } finally {
        setSending(false)
      }
    },
    [matterId, reportSectionCode, buildPayload, showConflict]
  )

  if (sent) {
    return (
      <div className="prose prose-sm max-w-none">
        {citedBlocks.map((block, blockIdx) => (
          <ParagraphBlock key={blockIdx} block={block} />
        ))}
        <div className="mt-3 flex items-center gap-2 text-sm text-green-700">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          Sent to {sectionDisplayName}
        </div>
      </div>
    )
  }

  return (
    <div className="prose prose-sm max-w-none">
      {citedBlocks.map((block, blockIdx) => (
        <div key={blockIdx} className="flex gap-2 group">
          <div className="pt-1 flex-shrink-0">
            <input
              type="checkbox"
              checked={selected[blockIdx]}
              onChange={() => toggleParagraph(blockIdx)}
              className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
          </div>
          <div className={`flex-1 transition-opacity ${!selected[blockIdx] ? 'opacity-40' : ''}`}>
            <ParagraphBlock block={block} />
          </div>
        </div>
      ))}

      <div className="mt-3 flex items-center gap-2 border-t border-gray-100 pt-3">
        <button
          className="text-xs text-gray-500 hover:text-gray-700"
          onClick={toggleAll}
        >
          {selectedCount === citedBlocks.length ? 'Deselect all' : 'Select all'}
        </button>

        <div className="flex-1" />

        {showConflict ? (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-amber-600">{sectionDisplayName} already has content.</span>
            <button
              onClick={() => handleSend('replace')}
              className="px-2 py-1 text-xs bg-amber-100 text-amber-700 rounded hover:bg-amber-200"
              disabled={sending}
            >
              Replace
            </button>
            <button
              onClick={() => handleSend('append')}
              className="px-2 py-1 text-xs bg-blue-100 text-blue-700 rounded hover:bg-blue-200"
              disabled={sending}
            >
              Append
            </button>
          </div>
        ) : (
          <button
            onClick={() => handleSend('replace')}
            disabled={sending || selectedCount === 0}
            className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
          >
            {sending ? (
              'Sending...'
            ) : (
              <>
                Send to {sectionDisplayName}
                <span className="text-blue-200">({selectedCount})</span>
              </>
            )}
          </button>
        )}
      </div>

      {error && (
        <div className="mt-2 text-sm text-red-600">{error}</div>
      )}
    </div>
  )
})

/** Renders a single cited block with inline citation chips */
const ParagraphBlock = memo(function ParagraphBlock({
  block,
}: {
  block: CitedBlock
}) {
  const chips: Array<{ documentId: string; page: number; spanIds: string[] }> = []

  if (block.citations && block.citations.length > 0) {
    const byPage = new Map<string, { documentId: string; page: number; spanIds: string[] }>()
    for (const cit of block.citations) {
      const key = `${cit.documentId}:${cit.page}`
      const entry = byPage.get(key) || {
        documentId: cit.documentId,
        page: cit.page,
        spanIds: [],
      }
      for (const sid of cit.spanIds) {
        if (!entry.spanIds.includes(sid)) {
          entry.spanIds.push(sid)
        }
      }
      byPage.set(key, entry)
    }
    chips.push(...Array.from(byPage.values()))
  }

  return (
    <span>
      <span className="whitespace-pre-wrap">{block.text}</span>
      {chips.length > 0 && (
        <span className="inline-flex flex-wrap gap-0.5 mx-0.5 align-baseline">
          {chips.map((chip, chipIdx) => (
            <CitationChip
              key={`${chip.documentId}-${chip.page}-${chipIdx}`}
              documentId={chip.documentId}
              page={chip.page}
              spanIds={chip.spanIds}
              variant="small"
            />
          ))}
        </span>
      )}
    </span>
  )
})

export default ParagraphSelector
