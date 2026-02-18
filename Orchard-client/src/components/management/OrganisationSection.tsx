'use client'

import { useState } from 'react'
import { useOrchard } from '@/context/OrchardContext'
import { organisationsAPI, CreateOrganisationPayload } from '@/lib/api'
import { Building, Plus, Check, Loader } from '@/components/ui/Icons'
import { cn } from '@/lib/utils'

export function OrganisationSection() {
  const {
    organisations,
    selectedOrganisation,
    setSelectedOrganisation,
    refreshOrganisations,
  } = useOrchard()

  const [isCreating, setIsCreating] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Form state
  const [displayName, setDisplayName] = useState('')
  const [slug, setSlug] = useState('')

  // Auto-generate slug from display name
  const handleDisplayNameChange = (value: string) => {
    setDisplayName(value)
    // Generate slug: lowercase, replace spaces with hyphens, remove special chars
    const generatedSlug = value
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .trim()
    setSlug(generatedSlug)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!displayName.trim() || !slug.trim()) return

    setIsSubmitting(true)
    setError(null)

    try {
      const payload: CreateOrganisationPayload = {
        displayName: displayName.trim(),
        slug: slug.trim(),
      }
      const newOrg = await organisationsAPI.create(payload)
      await refreshOrganisations()
      setSelectedOrganisation(newOrg)
      setIsCreating(false)
      setDisplayName('')
      setSlug('')
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create organisation')
    } finally {
      setIsSubmitting(false)
    }
  }

  const cancelCreate = () => {
    setIsCreating(false)
    setDisplayName('')
    setSlug('')
    setError(null)
  }

  return (
    <section className="rounded-xl border border-orchard bg-orchard-parchment p-6">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-orchard-moss/20">
            <Building className="h-5 w-5 text-orchard-forest" />
          </div>
          <div>
            <h2 className="heading-serif text-lg">Organisations</h2>
            <p className="text-sm text-orchard-text-muted">
              {organisations.length} organisation{organisations.length !== 1 ? 's' : ''}
            </p>
          </div>
        </div>
        {!isCreating && (
          <button
            onClick={() => setIsCreating(true)}
            className="flex items-center gap-2 rounded-lg bg-orchard-forest px-3 py-2 text-sm font-medium text-white hover:bg-orchard-forest/90 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>New</span>
          </button>
        )}
      </div>

      {/* Create Form */}
      {isCreating && (
        <form onSubmit={handleSubmit} className="mb-4 rounded-lg border border-orchard-sage/30 bg-white p-4">
          <h3 className="mb-3 text-sm font-semibold text-orchard-bark">
            Create Organisation
          </h3>
          
          {error && (
            <div className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-orchard-text-muted">
                Display Name *
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => handleDisplayNameChange(e.target.value)}
                placeholder="Acme Legal Services"
                className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
                required
                autoFocus
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-orchard-text-muted">
                Slug (URL-friendly identifier)
              </label>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="acme-legal"
                className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm font-mono focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
                required
              />
            </div>
          </div>

          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={cancelCreate}
              className="rounded-lg px-3 py-2 text-sm text-orchard-text-muted hover:bg-orchard-cream"
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !displayName.trim() || !slug.trim()}
              className="flex items-center gap-2 rounded-lg bg-orchard-forest px-4 py-2 text-sm font-medium text-white hover:bg-orchard-forest/90 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <Loader className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              <span>Create</span>
            </button>
          </div>
        </form>
      )}

      {/* Organisation List */}
      <div className="space-y-1">
        {organisations.length === 0 ? (
          <p className="py-4 text-center text-sm text-orchard-text-muted">
            No organisations yet. Create one to get started.
          </p>
        ) : (
          organisations.map((org) => (
            <button
              key={org.id}
              onClick={() => setSelectedOrganisation(org)}
              className={cn(
                'flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left transition-colors',
                selectedOrganisation?.id === org.id
                  ? 'bg-orchard-moss/20 ring-1 ring-orchard-sage'
                  : 'hover:bg-orchard-cream'
              )}
            >
              <div>
                <p className="text-sm font-medium text-orchard-bark">
                  {org.displayName}
                </p>
                <p className="text-xs text-orchard-text-muted font-mono">
                  {org.slug}
                </p>
              </div>
              {selectedOrganisation?.id === org.id && (
                <Check className="h-4 w-4 text-orchard-forest" />
              )}
            </button>
          ))
        )}
      </div>
    </section>
  )
}
