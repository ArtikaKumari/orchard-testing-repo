'use client'

import { useState, useCallback, useRef } from 'react'
import {
  agentAPI,
  factQueriesAPI,
  FactQuery,
  ExtractedFact,
  FactExtractionResult,
  FactExtractionEvent,
  AgentFactExtractionCompleteEvent,
} from './api'

export interface QueryProgress {
  queryCode: string
  question: string
  displayOrder: number
  status: 'pending' | 'running' | 'complete' | 'error'
  statusMessage?: string
  result?: FactExtractionResult
  error?: string
}

export interface SectionExtractionState {
  sectionCode: string
  status: 'idle' | 'loading' | 'running' | 'complete' | 'error'
  queries: QueryProgress[]
  facts: ExtractedFact[]  // Ordered facts flushed as queries complete
  errors: string[]
}

export interface UseFactExtractionOptions {
  matterId: string
  model?: string
  onFactsReady?: (facts: ExtractedFact[], queryCode: string) => void
  onQueryComplete?: (queryCode: string, result: FactExtractionResult) => void
  onSectionComplete?: (sectionCode: string, allFacts: ExtractedFact[]) => void
  onError?: (error: Error) => void
}

export interface UseFactExtractionReturn {
  state: SectionExtractionState | null
  extractSection: (sectionCode: string) => Promise<void>
  stop: () => void
  reset: () => void
}

/**
 * Hook for parallel fact extraction with ordered streaming.
 *
 * Executes all fact-queries for a section in parallel, but flushes
 * results in display_order so they appear sequentially to the user.
 */
export function useFactExtraction({
  matterId,
  model,
  onFactsReady,
  onQueryComplete,
  onSectionComplete,
  onError,
}: UseFactExtractionOptions): UseFactExtractionReturn {
  const [state, setState] = useState<SectionExtractionState | null>(null)
  const abortControllerRef = useRef<AbortController | null>(null)
  const resultsBufferRef = useRef<Map<number, FactExtractionResult | null>>(new Map())
  const nextToFlushRef = useRef<number>(0)

  const stop = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }
  }, [])

  const reset = useCallback(() => {
    stop()
    setState(null)
    resultsBufferRef.current.clear()
    nextToFlushRef.current = 0
  }, [stop])

  const extractSection = useCallback(async (sectionCode: string) => {
    // Reset state
    stop()
    resultsBufferRef.current.clear()
    nextToFlushRef.current = 0

    // Create abort controller
    abortControllerRef.current = new AbortController()
    const signal = abortControllerRef.current.signal

    // Initialize state
    setState({
      sectionCode,
      status: 'loading',
      queries: [],
      facts: [],
      errors: [],
    })

    try {
      // Fetch queries for section
      const queries = await factQueriesAPI.list(sectionCode)

      if (queries.length === 0) {
        setState(prev => prev ? { ...prev, status: 'complete' } : null)
        onSectionComplete?.(sectionCode, [])
        return
      }

      // Sort by displayOrder
      const sortedQueries = [...queries].sort((a, b) => a.displayOrder - b.displayOrder)

      // Initialize query progress
      const queryProgress: QueryProgress[] = sortedQueries.map(q => ({
        queryCode: q.queryCode,
        question: q.question,
        displayOrder: q.displayOrder,
        status: 'pending',
      }))

      setState(prev => prev ? {
        ...prev,
        status: 'running',
        queries: queryProgress,
      } : null)

      // Track all facts for final callback
      const allFacts: ExtractedFact[] = []

      // Flush results in order
      const flushResults = () => {
        while (resultsBufferRef.current.has(nextToFlushRef.current)) {
          const result = resultsBufferRef.current.get(nextToFlushRef.current)
          if (result) {
            const query = sortedQueries[nextToFlushRef.current]

            // Attach retrieved_pages and query_code to each fact for saving
            const factsWithPages = result.facts.map(f => ({
              ...f,
              retrieved_pages: result.retrieved_pages,
              query_code: query.queryCode,
            }))

            // Add facts to ordered list
            allFacts.push(...factsWithPages)

            setState(prev => {
              if (!prev) return null
              return {
                ...prev,
                facts: [...prev.facts, ...factsWithPages],
              }
            })

            // Fire callback
            onFactsReady?.(factsWithPages, query.queryCode)
          }
          nextToFlushRef.current++
        }
      }

      // Run all queries in parallel
      const promises = sortedQueries.map(async (query, index) => {
        // Update status to running
        setState(prev => {
          if (!prev) return null
          const newQueries = [...prev.queries]
          newQueries[index] = { ...newQueries[index], status: 'running' }
          return { ...prev, queries: newQueries }
        })

        try {
          // Stream fact extraction
          let result: FactExtractionResult | null = null

          for await (const event of agentAPI.streamFactExtraction(
            { fact_query_id: query.id, matter_id: matterId, model },
            signal
          )) {
            if (signal.aborted) return

            if (event.event === 'status') {
              setState(prev => {
                if (!prev) return null
                const newQueries = [...prev.queries]
                newQueries[index] = {
                  ...newQueries[index],
                  statusMessage: event.message,
                }
                return { ...prev, queries: newQueries }
              })
            } else if (event.event === 'fact_extraction_complete') {
              const completeEvent = event as AgentFactExtractionCompleteEvent
              result = {
                facts: completeEvent.facts,
                not_found: completeEvent.not_found,
                retrieved_pages: completeEvent.retrieved_pages,
              }
            } else if (event.event === 'error') {
              throw new Error(event.error || 'Unknown error')
            }
          }

          if (result) {
            // Update query status
            setState(prev => {
              if (!prev) return null
              const newQueries = [...prev.queries]
              newQueries[index] = {
                ...newQueries[index],
                status: 'complete',
                result,
              }
              return { ...prev, queries: newQueries }
            })

            // Store result in buffer
            resultsBufferRef.current.set(index, result)

            // Fire query complete callback
            onQueryComplete?.(query.queryCode, result)

            // Try to flush in-order results
            flushResults()
          }
        } catch (err) {
          if (signal.aborted) return

          const errorMessage = err instanceof Error ? err.message : 'Unknown error'

          setState(prev => {
            if (!prev) return null
            const newQueries = [...prev.queries]
            newQueries[index] = {
              ...newQueries[index],
              status: 'error',
              error: errorMessage,
            }
            return {
              ...prev,
              queries: newQueries,
              errors: [...prev.errors, `${query.queryCode}: ${errorMessage}`],
            }
          })

          // Store null to allow flushing to continue
          resultsBufferRef.current.set(index, null)
          flushResults()
        }
      })

      // Wait for all queries
      await Promise.all(promises)

      if (!signal.aborted) {
        setState(prev => prev ? { ...prev, status: 'complete' } : null)
        onSectionComplete?.(sectionCode, allFacts)
      }
    } catch (err) {
      if (!signal.aborted) {
        const error = err instanceof Error ? err : new Error('Failed to extract section')
        setState(prev => prev ? { ...prev, status: 'error', errors: [error.message] } : null)
        onError?.(error)
      }
    }
  }, [matterId, model, onFactsReady, onQueryComplete, onSectionComplete, onError, stop])

  return {
    state,
    extractSection,
    stop,
    reset,
  }
}
