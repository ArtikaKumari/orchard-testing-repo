'use client'

import { useEffect } from 'react'
import { Header } from '@/components/layout/Header'
import { MatterTabs } from '@/components/navigation/MatterTabs'
import { ChatPanel } from '@/components/chat/ChatPanel'
import { PdfPanel } from '@/components/pdf/PdfPanel'
import { IngestPanel } from '@/components/documents/IngestPanel'
import { ReportView } from '@/components/report/ReportView'
import { useOrchard } from '@/context/OrchardContext'
import { cn } from '@/lib/utils'

export default function Home() {
  const { activeTab, pdfPanelVisible, setPdfPanelVisible } = useOrchard()

  // Close PDF panel on Escape
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && pdfPanelVisible) {
        setPdfPanelVisible(false)
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [pdfPanelVisible, setPdfPanelVisible])

  const renderContent = () => {
    switch (activeTab) {
      case 'facts':
        return <ChatPanel mode="facts" />
      case 'sheldon':
        return <ChatPanel mode="sheldon" />
      case 'report':
        return <ReportView />
      default:
        return null
    }
  }

  return (
    <div className="flex flex-col h-screen">
      <Header />
      <MatterTabs />
      <main className="relative flex-1 overflow-hidden">
        <div
          className={cn(
            'h-full transition-[margin] duration-300 ease-out',
            pdfPanelVisible && 'mr-[560px]'
          )}
        >
          {renderContent()}
        </div>

        {/* PDF viewer — floats over the middle content, anchored to right edge */}
        <aside
          className={cn(
            'absolute right-0 top-0 z-30 h-full w-[560px] shadow-orchard-lg transition-transform duration-300 ease-out',
            pdfPanelVisible ? 'translate-x-0' : 'translate-x-full'
          )}
        >
          <PdfPanel />
        </aside>
      </main>
      <IngestPanel />
    </div>
  )
}





