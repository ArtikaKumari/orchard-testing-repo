'use client'

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  ReactNode,
} from 'react'
import {
  organisationsAPI,
  mattersAPI,
  Organisation,
  Matter,
  Document,
} from '@/lib/api'
import { DEFAULT_MODEL } from '@/lib/models'

// Storage keys for persisting state
const ACTIVE_TAB_STORAGE_KEY = 'orchard-active-tab'
const SELECTED_ORG_STORAGE_KEY = 'orchard-selected-org'
const SELECTED_MATTER_STORAGE_KEY = 'orchard-selected-matter'

export type TaskType = string
export type ActiveTab = 'facts' | 'report' | 'sheldon'

// Sub-document selection info for page range filtering
export interface SubDocSelection {
  documentId: string
  startPage: number  // 0-indexed
  endPage: number    // 0-indexed
}

interface OrchardContextType {
  // Organisation & Matter selection
  organisations: Organisation[]
  selectedOrganisation: Organisation | null
  setSelectedOrganisation: (org: Organisation | null) => void
  
  matters: Matter[]
  selectedMatter: Matter | null
  setSelectedMatter: (matter: Matter | null) => void
  
  documents: Document[]
  
  // Selected documents for chat context
  selectedDocumentIds: Set<string>
  toggleDocumentSelection: (documentId: string) => void
  selectAllDocuments: () => void
  deselectAllDocuments: () => void
  
  // Sub-document selection for granular filtering
  selectedSubDocs: Map<string, SubDocSelection>  // keyed by subDocId
  toggleSubDocSelection: (subDocId: string, documentId: string, startPage: number, endPage: number) => void
  clearSubDocSelections: () => void
  getSelectedPageRanges: () => Array<{ documentId: string; startPage: number; endPage: number }>
  
  // Task type for quick tasks
  taskType: TaskType
  setTaskType: (type: TaskType) => void
  
  // PDF viewer state
  selectedDocumentId: string | null
  setSelectedDocumentId: (id: string | null) => void
  highlightedPage: number | null
  highlightedSpans: string[] // Can be [single] or [rangeStart, rangeEnd]
  navigateToCitation: (documentId: string, page: number, spanIds?: string[]) => void
  
  // PDF panel visibility
  pdfPanelVisible: boolean
  setPdfPanelVisible: (visible: boolean) => void
  
  // Model selection
  selectedModel: string
  setSelectedModel: (model: string) => void
  
  // Loading states
  isLoading: boolean
  
  // Navigation drawer state
  navDrawerOpen: boolean
  setNavDrawerOpen: (open: boolean) => void
  
  // Document ingestion panel state
  ingestPanelOpen: boolean
  setIngestPanelOpen: (open: boolean) => void
  
  // Active tab for matter view
  activeTab: ActiveTab
  setActiveTab: (tab: ActiveTab) => void

  // Refresh callbacks
  refreshOrganisations: () => Promise<void>
  refreshMatters: () => Promise<void>
  refreshDocuments: () => Promise<void>
}

const OrchardContext = createContext<OrchardContextType | null>(null)

export function OrchardProvider({ children }: { children: ReactNode }) {
  // Organisation & Matter state
  const [organisations, setOrganisations] = useState<Organisation[]>([])
  const [selectedOrganisation, setSelectedOrganisation] = useState<Organisation | null>(null)
  const [matters, setMatters] = useState<Matter[]>([])
  const [selectedMatter, setSelectedMatter] = useState<Matter | null>(null)
  const [documents, setDocuments] = useState<Document[]>([])
  
  // Document selection for chat context
  const [selectedDocumentIds, setSelectedDocumentIds] = useState<Set<string>>(new Set())
  const [taskType, setTaskType] = useState<TaskType>('default')
  
  // Sub-document selection for granular filtering
  const [selectedSubDocs, setSelectedSubDocs] = useState<Map<string, SubDocSelection>>(new Map())
  
  // PDF viewer state
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(null)
  const [highlightedPage, setHighlightedPage] = useState<number | null>(null)
  const [highlightedSpans, setHighlightedSpans] = useState<string[]>([])
  const [pdfPanelVisible, setPdfPanelVisible] = useState(false)
  
  // Model selection
  const [selectedModel, setSelectedModel] = useState(DEFAULT_MODEL)
  
  const [isLoading, setIsLoading] = useState(true)
  
  // Navigation drawer state
  const [navDrawerOpen, setNavDrawerOpen] = useState(false)
  
  // Document ingestion panel state
  const [ingestPanelOpen, setIngestPanelOpen] = useState(false)
  
  // Active tab for matter view - persisted to localStorage
  const [activeTab, setActiveTabState] = useState<ActiveTab>('facts')
  
  // Load activeTab from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(ACTIVE_TAB_STORAGE_KEY)
      // Migrate old 'documents' value to 'facts'
      if (stored === 'documents') {
        setActiveTabState('facts')
        localStorage.setItem(ACTIVE_TAB_STORAGE_KEY, 'facts')
      } else if (stored === 'facts' || stored === 'report' || stored === 'sheldon') {
        setActiveTabState(stored)
      }
    } catch {
      // localStorage not available
    }
  }, [])
  
  // Custom setter that updates both state and localStorage
  const setActiveTab = useCallback((tab: ActiveTab) => {
    setActiveTabState(tab)
    try {
      localStorage.setItem(ACTIVE_TAB_STORAGE_KEY, tab)
    } catch {
      // localStorage not available
    }
  }, [])

  // Document selection handlers
  const toggleDocumentSelection = useCallback((documentId: string) => {
    setSelectedDocumentIds((prev) => {
      const next = new Set(prev)
      if (next.has(documentId)) {
        next.delete(documentId)
      } else {
        next.add(documentId)
      }
      return next
    })
  }, [])
  
  const selectAllDocuments = useCallback(() => {
    const processedDocs = documents.filter((d) => d.status === 'ragorch-complete')
    setSelectedDocumentIds(new Set(processedDocs.map((d) => d.id)))
  }, [documents])
  
  const deselectAllDocuments = useCallback(() => {
    setSelectedDocumentIds(new Set())
  }, [])
  
  // Sub-document selection handlers
  const toggleSubDocSelection = useCallback((
    subDocId: string,
    documentId: string,
    startPage: number,
    endPage: number
  ) => {
    setSelectedSubDocs((prev) => {
      const next = new Map(prev)
      if (next.has(subDocId)) {
        next.delete(subDocId)
      } else {
        next.set(subDocId, { documentId, startPage, endPage })
      }
      return next
    })
  }, [])
  
  const clearSubDocSelections = useCallback(() => {
    setSelectedSubDocs(new Map())
  }, [])
  
  const getSelectedPageRanges = useCallback(() => {
    return Array.from(selectedSubDocs.values())
  }, [selectedSubDocs])

  // Refresh callbacks for after creating new orgs/matters/documents
  const refreshOrganisations = useCallback(async () => {
    try {
      const orgs = await organisationsAPI.list()
      setOrganisations(orgs)
    } catch (error) {
      console.error('Failed to refresh organisations:', error)
    }
  }, [])

  const refreshMatters = useCallback(async () => {
    if (!selectedOrganisation) return
    try {
      const matterList = await mattersAPI.list(selectedOrganisation.id)
      setMatters(matterList)
    } catch (error) {
      console.error('Failed to refresh matters:', error)
    }
  }, [selectedOrganisation])

  const refreshDocuments = useCallback(async () => {
    if (!selectedOrganisation || !selectedMatter) return
    try {
      const data = await mattersAPI.getWithDocuments(
        selectedOrganisation.id,
        selectedMatter.id
      )
      const docs = data.documents || []
      setDocuments(docs)
      // Auto-select newly processed documents
      const processedDocs = docs.filter((d: Document) => d.status === 'ragorch-complete')
      setSelectedDocumentIds(new Set(processedDocs.map((d: Document) => d.id)))
    } catch (error) {
      console.error('Failed to refresh documents:', error)
    }
  }, [selectedOrganisation, selectedMatter])

  // Wrapper setter for organisation that persists to localStorage
  const handleSetSelectedOrganisation = useCallback((org: Organisation | null) => {
    setSelectedOrganisation(org)
    try {
      if (org) {
        localStorage.setItem(SELECTED_ORG_STORAGE_KEY, org.id)
      } else {
        localStorage.removeItem(SELECTED_ORG_STORAGE_KEY)
      }
    } catch {
      // localStorage not available
    }
  }, [])

  // Wrapper setter for matter that persists to localStorage
  const handleSetSelectedMatter = useCallback((matter: Matter | null) => {
    setSelectedMatter(matter)
    try {
      if (matter) {
        localStorage.setItem(SELECTED_MATTER_STORAGE_KEY, matter.id)
      } else {
        localStorage.removeItem(SELECTED_MATTER_STORAGE_KEY)
      }
    } catch {
      // localStorage not available
    }
  }, [])

  // Load organisations on mount
  useEffect(() => {
    const loadOrganisations = async () => {
      try {
        const orgs = await organisationsAPI.list()
        setOrganisations(orgs)
        
        // Try to restore saved org from localStorage, otherwise use first
        let orgToSelect: Organisation | null = null
        try {
          const savedOrgId = localStorage.getItem(SELECTED_ORG_STORAGE_KEY)
          if (savedOrgId) {
            orgToSelect = orgs.find(o => o.id === savedOrgId) || null
          }
        } catch {
          // localStorage not available
        }
        
        // Fall back to first org if saved not found
        if (!orgToSelect && orgs.length > 0) {
          orgToSelect = orgs[0]
        }
        
        if (orgToSelect) {
          setSelectedOrganisation(orgToSelect)
        }
      } catch (error) {
        console.error('Failed to load organisations:', error)
      } finally {
        setIsLoading(false)
      }
    }
    loadOrganisations()
  }, [])

  // Load matters when organisation changes
  useEffect(() => {
    if (!selectedOrganisation) {
      setMatters([])
      setSelectedMatter(null)
      return
    }
    
    const loadMatters = async () => {
      try {
        const matterList = await mattersAPI.list(selectedOrganisation.id)
        setMatters(matterList)
        
        // Try to restore saved matter from localStorage, otherwise use first
        let matterToSelect: Matter | null = null
        try {
          const savedMatterId = localStorage.getItem(SELECTED_MATTER_STORAGE_KEY)
          if (savedMatterId) {
            matterToSelect = matterList.find(m => m.id === savedMatterId) || null
          }
        } catch {
          // localStorage not available
        }
        
        // Fall back to first matter if saved not found
        if (!matterToSelect && matterList.length > 0) {
          matterToSelect = matterList[0]
        }
        
        if (matterToSelect) {
          setSelectedMatter(matterToSelect)
        }
      } catch (error) {
        console.error('Failed to load matters:', error)
      }
    }
    loadMatters()
  }, [selectedOrganisation])

  // Load documents when matter changes
  useEffect(() => {
    if (!selectedOrganisation || !selectedMatter) {
      setDocuments([])
      setSelectedDocumentIds(new Set())
      return
    }
    
    const loadDocuments = async () => {
      try {
        const data = await mattersAPI.getWithDocuments(
          selectedOrganisation.id,
          selectedMatter.id
        )
        const docs = data.documents || []
        setDocuments(docs)
        // Auto-select all processed documents
        const processedDocs = docs.filter((d: Document) => d.status === 'ragorch-complete')
        setSelectedDocumentIds(new Set(processedDocs.map((d: Document) => d.id)))
      } catch (error) {
        console.error('Failed to load documents:', error)
      }
    }
    loadDocuments()
  }, [selectedOrganisation, selectedMatter])

  // Navigate to a specific citation in the PDF
  // spanIds can be [single] or [rangeStart, rangeEnd]
  const navigateToCitation = useCallback(
    (documentId: string, page: number, spanIds?: string[]) => {
      const spans = spanIds || []
      setSelectedDocumentId(documentId)
      setHighlightedPage(page)
      setHighlightedSpans(spans)
      setPdfPanelVisible(true)
      
      // Dispatch event for PDF viewer to handle
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('pdf-navigate', {
            detail: { documentId, page, spanIds: spans },
          })
        )
      }
    },
    []
  )

  return (
    <OrchardContext.Provider
      value={{
        organisations,
        selectedOrganisation,
        setSelectedOrganisation: handleSetSelectedOrganisation,
        matters,
        selectedMatter,
        setSelectedMatter: handleSetSelectedMatter,
        documents,
        selectedDocumentIds,
        toggleDocumentSelection,
        selectAllDocuments,
        deselectAllDocuments,
        selectedSubDocs,
        toggleSubDocSelection,
        clearSubDocSelections,
        getSelectedPageRanges,
        taskType,
        setTaskType,
        selectedDocumentId,
        setSelectedDocumentId,
        highlightedPage,
        highlightedSpans,
        navigateToCitation,
        pdfPanelVisible,
        setPdfPanelVisible,
        selectedModel,
        setSelectedModel,
        isLoading,
        navDrawerOpen,
        setNavDrawerOpen,
        ingestPanelOpen,
        setIngestPanelOpen,
        activeTab,
        setActiveTab,
        refreshOrganisations,
        refreshMatters,
        refreshDocuments,
      }}
    >
      {children}
    </OrchardContext.Provider>
  )
}

export function useOrchard() {
  const context = useContext(OrchardContext)
  if (!context) {
    throw new Error('useOrchard must be used within an OrchardProvider')
  }
  return context
}




