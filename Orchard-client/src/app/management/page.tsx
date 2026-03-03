'use client'

import Link from 'next/link'
import { NavToggle } from '@/components/navigation/NavToggle'
import { OrganisationSection } from '@/components/management/OrganisationSection'
import { MatterSection } from '@/components/management/MatterSection'
import { DocumentsSection } from '@/components/management/DocumentsSection'
import { Leaf, ArrowLeft } from '@/components/ui/Icons'

export default function ManagementPage() {
  return (
    <div className="flex min-h-screen flex-col bg-orchard-cream">
      {/* Header */}
      <header className="sticky top-0 z-10 h-16 flex-shrink-0 border-b border-orchard bg-orchard-parchment px-6">
        <div className="flex h-full items-center justify-between">
          <div className="flex items-center gap-4">
            <NavToggle />
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orchard-forest text-white">
                <Leaf className="h-5 w-5" />
              </div>
              <div>
                <h1 className="heading-serif text-lg leading-tight">Management</h1>
                <p className="text-xs text-orchard-text-muted">
                  Organisations, Matters &amp; Documents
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

      {/* Main Content */}
      <main className="flex-1 overflow-auto p-6">
        <div className="mx-auto max-w-4xl">
          <div className="mb-6">
            <h2 className="heading-serif text-2xl mb-2">Manage Your Workspace</h2>
            <p className="text-orchard-text-muted">
              Create and organise your organisations and matters. Select a matter to view
              and manage its documents, or head to the workspace to analyse them.
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <OrganisationSection />
            <MatterSection />
          </div>

          <div className="mt-6">
            <DocumentsSection />
          </div>
        </div>
      </main>
    </div>
  )
}
