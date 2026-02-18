'use client'

import { useState, useRef, useCallback, useEffect, ReactNode } from 'react'
import { useOrchard } from '@/context/OrchardContext'
import { clsx } from 'clsx'

interface ResizablePanelsProps {
  leftPanel: ReactNode
  rightPanel: ReactNode
  defaultLeftWidth?: number // percentage
  minLeftWidth?: number // percentage
  maxLeftWidth?: number // percentage
}

export function ResizablePanels({
  leftPanel,
  rightPanel,
  defaultLeftWidth = 55,
  minLeftWidth = 30,
  maxLeftWidth = 80,
}: ResizablePanelsProps) {
  const { pdfPanelVisible } = useOrchard()
  const [leftWidth, setLeftWidth] = useState(defaultLeftWidth)
  const [isDragging, setIsDragging] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging || !containerRef.current) return

      const container = containerRef.current
      const rect = container.getBoundingClientRect()
      const newLeftWidth = ((e.clientX - rect.left) / rect.width) * 100

      // Clamp to min/max
      const clampedWidth = Math.min(Math.max(newLeftWidth, minLeftWidth), maxLeftWidth)
      setLeftWidth(clampedWidth)
    },
    [isDragging, minLeftWidth, maxLeftWidth]
  )

  const handleMouseUp = useCallback(() => {
    setIsDragging(false)
  }, [])

  // Attach global listeners for drag
  useEffect(() => {
    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove)
      document.addEventListener('mouseup', handleMouseUp)
      document.body.style.cursor = 'col-resize'
      document.body.style.userSelect = 'none'
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
  }, [isDragging, handleMouseMove, handleMouseUp])

  return (
    <div ref={containerRef} className="flex h-full w-full">
      {/* Left Panel (Chat) */}
      <div
        className="h-full overflow-hidden panel-transition"
        style={{ width: pdfPanelVisible ? `${leftWidth}%` : '100%' }}
      >
        {leftPanel}
      </div>

      {/* Resize Handle */}
      {pdfPanelVisible && (
        <div
          onMouseDown={handleMouseDown}
          className={clsx(
            'resize-handle relative z-10 h-full w-1 flex-shrink-0',
            'bg-orchard-border transition-colors',
            isDragging && 'bg-orchard-moss'
          )}
        >
          {/* Visual indicator */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <div className="flex flex-col gap-0.5">
              <div className="h-1 w-1 rounded-full bg-orchard-sage" />
              <div className="h-1 w-1 rounded-full bg-orchard-sage" />
              <div className="h-1 w-1 rounded-full bg-orchard-sage" />
            </div>
          </div>
        </div>
      )}

      {/* Right Panel (PDF) */}
      {pdfPanelVisible && (
        <div
          className="h-full overflow-hidden panel-transition"
          style={{ width: `${100 - leftWidth}%` }}
        >
          {rightPanel}
        </div>
      )}
    </div>
  )
}





