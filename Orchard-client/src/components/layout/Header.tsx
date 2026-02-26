'use client'

import { useOrchard } from '@/context/OrchardContext'
import { NavToggle } from '@/components/navigation/NavToggle'
import { ChevronDown, FileText, Leaf, FolderPlus } from '@/components/ui/Icons'
import { useSession, signOut } from 'next-auth/react'
import { useRouter } from 'next/navigation'

export function Header() {
  const {
    organisations,
    selectedOrganisation,
    setSelectedOrganisation,
    matters,
    selectedMatter,
    setSelectedMatter,
    pdfPanelVisible,
    setPdfPanelVisible,
    setIngestPanelOpen,
  } = useOrchard()

 const { data: session } = useSession()
 const router = useRouter()

  return (
    <header className="h-16 flex-shrink-0 border-b border-orchard bg-orchard-parchment px-6">
      <div className="flex h-full items-center justify-between">
        {/* Logo & Brand */}
        <div className="flex items-center gap-4">
          <NavToggle />
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orchard-forest text-white">
              <Leaf className="h-5 w-5" />
            </div>
            <div>
              <h1 className="heading-serif text-lg leading-tight">Orchard AI</h1>
              <p className="text-xs text-orchard-text-muted">Document Intelligence</p>
            </div>
          </div>
        </div>

        {/* Matter Selector */}
        <div className="flex items-center gap-4">
          {/* Organisation dropdown */}
          <div className="relative">
            <select
              value={selectedOrganisation?.id || ''}
              onChange={(e) => {
                const org = organisations.find((o) => o.id === e.target.value)
                setSelectedOrganisation(org || null)
              }}
              className="appearance-none rounded-lg border border-orchard bg-white py-2 pl-3 pr-8 text-sm text-orchard-bark focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
            >
              <option value="">Select organisation...</option>
              {organisations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.displayName}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-orchard-sage" />
          </div>

          {/* Matter dropdown */}
          <div className="relative">
            <select
              value={selectedMatter?.id || ''}
              onChange={(e) => {
                const matter = matters.find((m) => m.id === e.target.value)
                setSelectedMatter(matter || null)
              }}
              disabled={!selectedOrganisation}
              className="appearance-none rounded-lg border border-orchard bg-white py-2 pl-3 pr-8 text-sm text-orchard-bark focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="">Select matter...</option>
              {matters.map((matter) => (
                <option key={matter.id} value={matter.id}>
                  {matter.matterNumber} - {matter.title}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-orchard-sage" />
          </div>

          {/* Add Documents Button - only when matter selected */}
          {selectedMatter && (
            <button
              onClick={() => setIngestPanelOpen(true)}
              className="flex items-center gap-2 rounded-lg border border-orchard-sage bg-white px-3 py-2 text-sm text-orchard-bark hover:bg-orchard-cream transition-colors"
              title="Add documents to matter"
            >
              <FolderPlus className="h-4 w-4 text-orchard-sage" />
              <span className="hidden sm:inline">Add Docs</span>
            </button>
          )}

          {/* PDF Panel Toggle */}
          <button
            onClick={() => setPdfPanelVisible(!pdfPanelVisible)}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${
              pdfPanelVisible
                ? 'bg-orchard-forest text-white'
                : 'bg-white border border-orchard text-orchard-bark hover:bg-orchard-cream'
            }`}
            title={pdfPanelVisible ? 'Hide PDF panel' : 'Show PDF panel'}
          >
            <FileText className="h-4 w-4" />
            <span className="hidden sm:inline">Documents</span>
          </button>

        {/* Login / Logout */}
          {session ? (
            <button
              onClick={() => signOut({ callbackUrl: '/' })}
              className="flex items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
              title="Sign out"
            >
              <span className="hidden sm:inline">Logout</span>
            </button>
          ) : (
            <button
              onClick={() => router.push('/authentication')}
              className="flex items-center gap-2 rounded-lg border border-orchard bg-white px-3 py-2 text-sm text-orchard-bark hover:bg-orchard-cream transition-colors"
              title="Sign in with Google"
            >
              <span className="hidden sm:inline">Login</span>
            </button>
          )}
        </div>
      </div>
    </header>
  )
}





