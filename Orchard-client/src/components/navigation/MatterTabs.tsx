'use client'

import { useOrchard, ActiveTab } from '@/context/OrchardContext'
import { cn } from '@/lib/utils'
import { FileSearch, FileText, User } from '@/components/ui/Icons'

interface TabConfig {
  id: ActiveTab
  label: string
  icon: React.ReactNode
}

const tabs: TabConfig[] = [
  {
    id: 'facts',
    label: 'Facts',
    icon: <FileSearch className="h-4 w-4" />,
  },
  {
    id: 'sheldon',
    label: 'Sheldon',
    icon: <User className="h-4 w-4" />,
  },
  {
    id: 'report',
    label: 'Report',
    icon: <FileText className="h-4 w-4" />,
  },
]

export function MatterTabs() {
  const { selectedMatter, activeTab, setActiveTab } = useOrchard()

  // Don't show tabs if no matter selected
  if (!selectedMatter) {
    return null
  }

  return (
    <div className="flex-shrink-0 border-b border-orchard bg-orchard-cream">
      <div className="flex items-center px-6">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'flex items-center gap-2 px-4 py-3 text-sm font-medium transition-colors border-b-2 -mb-[1px]',
              activeTab === tab.id
                ? 'border-orchard-forest text-orchard-forest bg-white/50'
                : 'border-transparent text-orchard-text-muted hover:text-orchard-bark hover:bg-orchard-moss/10'
            )}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
        
        {/* Matter info */}
        <div className="ml-auto flex items-center gap-2 text-sm text-orchard-text-muted">
          <span className="font-mono text-xs">{selectedMatter.matterNumber}</span>
          <span>·</span>
          <span className="truncate max-w-[200px]">{selectedMatter.title}</span>
        </div>
      </div>
    </div>
  )
}
