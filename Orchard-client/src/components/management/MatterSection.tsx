'use client'

import { useState } from 'react'
import { useOrchard } from '@/context/OrchardContext'
import { mattersAPI, CreateMatterPayload } from '@/lib/api'
import { Briefcase, Plus, Check, Loader, ChevronRight } from '@/components/ui/Icons'
import { cn } from '@/lib/utils'

export function MatterSection() {
  const {
    selectedOrganisation,
    matters,
    selectedMatter,
    setSelectedMatter,
    refreshMatters,
  } = useOrchard()

  const [isCreating, setIsCreating] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Form state
  const [matterNumber, setMatterNumber] = useState('')
  const [title, setTitle] = useState('')
  const [expertName, setExpertName] = useState('')
  const [dateOfInstruction, setDateOfInstruction] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedOrganisation || !matterNumber.trim() || !title.trim()) return

    setIsSubmitting(true)
    setError(null)

    try {
      const payload: CreateMatterPayload = {
        matterNumber: matterNumber.trim(),
        title: title.trim(),
        expertName: expertName.trim() || undefined,
        dateOfInstruction: dateOfInstruction || undefined,
      }
      const newMatter = await mattersAPI.create(selectedOrganisation.id, payload)
      await refreshMatters()
      setSelectedMatter(newMatter)
      setIsCreating(false)
      resetForm()
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create matter')
    } finally {
      setIsSubmitting(false)
    }
  }

  const resetForm = () => {
    setMatterNumber('')
    setTitle('')
    setExpertName('')
    setDateOfInstruction('')
    setError(null)
  }

  const cancelCreate = () => {
    setIsCreating(false)
    resetForm()
  }

  if (!selectedOrganisation) {
    return (
      <section className="rounded-xl border border-orchard bg-orchard-parchment p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-orchard-moss/20">
            <Briefcase className="h-5 w-5 text-orchard-sage" />
          </div>
          <div>
            <h2 className="heading-serif text-lg text-orchard-text-muted">Matters</h2>
          </div>
        </div>
        <p className="py-4 text-center text-sm text-orchard-text-muted">
          Select an organisation to view and manage matters.
        </p>
      </section>
    )
  }

  return (
    <section className="rounded-xl border border-orchard bg-orchard-parchment p-6">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-orchard-moss/20">
            <Briefcase className="h-5 w-5 text-orchard-forest" />
          </div>
          <div>
            <h2 className="heading-serif text-lg">Matters</h2>
            <p className="text-sm text-orchard-text-muted">
              {matters.length} matter{matters.length !== 1 ? 's' : ''} in{' '}
              <span className="font-medium">{selectedOrganisation.displayName}</span>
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
            Create Matter
          </h3>
          
          {error && (
            <div className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-orchard-text-muted">
                Matter Number *
              </label>
              <input
                type="text"
                value={matterNumber}
                onChange={(e) => setMatterNumber(e.target.value)}
                placeholder="MAT-2026-001"
                className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
                required
                autoFocus
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-orchard-text-muted">
                Title *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Smith v Jones"
                className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-orchard-text-muted">
                Expert Name
              </label>
              <input
                type="text"
                value={expertName}
                onChange={(e) => setExpertName(e.target.value)}
                placeholder="Dr. Jane Smith"
                className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-orchard-text-muted">
                Date of Instruction
              </label>
              <input
                type="date"
                value={dateOfInstruction}
                onChange={(e) => setDateOfInstruction(e.target.value)}
                className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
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
              disabled={isSubmitting || !matterNumber.trim() || !title.trim()}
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

      {/* Matter List */}
      <div className="space-y-1">
        {matters.length === 0 ? (
          <p className="py-4 text-center text-sm text-orchard-text-muted">
            No matters yet. Create one to get started.
          </p>
        ) : (
          matters.map((matter) => (
            <button
              key={matter.id}
              onClick={() => setSelectedMatter(matter)}
              className={cn(
                'flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left transition-colors',
                selectedMatter?.id === matter.id
                  ? 'bg-orchard-moss/20 ring-1 ring-orchard-sage'
                  : 'hover:bg-orchard-cream'
              )}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-orchard-text-muted">
                    {matter.matterNumber}
                  </span>
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[10px] font-medium uppercase',
                      matter.status === 'open'
                        ? 'bg-green-100 text-green-700'
                        : matter.status === 'closed'
                        ? 'bg-gray-100 text-gray-600'
                        : 'bg-amber-100 text-amber-700'
                    )}
                  >
                    {matter.status}
                  </span>
                </div>
                <p className="truncate text-sm font-medium text-orchard-bark">
                  {matter.title}
                </p>
              </div>
              <ChevronRight
                className={cn(
                  'h-4 w-4 flex-shrink-0 transition-colors',
                  selectedMatter?.id === matter.id
                    ? 'text-orchard-forest'
                    : 'text-orchard-sage'
                )}
              />
            </button>
          ))
        )}
      </div>
    </section>
  )
}
