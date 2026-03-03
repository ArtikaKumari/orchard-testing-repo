'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { NavToggle } from '@/components/navigation/NavToggle'
import { Leaf, ArrowLeft, Edit2, Check, X, RefreshCw, ChevronDown, ChevronRight } from '@/components/ui/Icons'
import { promptsApi, Prompt } from '@/lib/api'

// Sub-categories within the agent service for clearer organisation
const AGENT_SUBCATEGORIES: Record<string, { label: string; description: string; prompts: string[] }> = {
  sheldon: {
    label: 'Sheldon Mode',
    description: 'System prompt layers and search instructions for cited prose generation.',
    prompts: ['sheldon_system_prompt', 'mml_style_guide', 'sheldon_search_prompt'],
  },
  // Facts mode hidden for now — will be revived later
  // facts: {
  //   label: 'Facts Mode',
  //   description: 'System prompt and citation retrieval for fact extraction.',
  //   prompts: ['system_prompt', 'citation_retrieval'],
  // },
  general: {
    label: 'General',
    description: 'Prompts used across modes.',
    prompts: ['loi_extraction'],
  },
}

// Facts mode prompts — hidden from display while dormant (not deleted from DB)
const HIDDEN_AGENT_PROMPTS = new Set(['system_prompt', 'citation_retrieval'])

// Friendly display names for prompt codes
const PROMPT_LABELS: Record<string, string> = {
  sheldon_system_prompt: 'System Prompt (Layer 0)',
  mml_style_guide: 'MML Style Guide (Layer 1)',
  sheldon_search_prompt: 'Search Agent Instructions',
  system_prompt: 'System Prompt',
  citation_retrieval: 'Citation Retrieval',
  loi_extraction: 'Letter of Instruction Extraction',
}

// Service-level display
const SERVICE_CONFIG: Record<string, { label: string; description: string }> = {
  agent: { label: 'Orchard Agent', description: 'Prompts for AI-powered document analysis and report generation.' },
  ragorch: { label: 'RAGorch Pipeline', description: 'Document processing, OCR, and classification prompts.' },
}

// Services hidden from the prompts page
const HIDDEN_SERVICES = new Set(['section'])

function groupByService(prompts: Prompt[]): Record<string, Prompt[]> {
  return prompts.reduce((acc, prompt) => {
    if (!acc[prompt.service]) acc[prompt.service] = []
    acc[prompt.service].push(prompt)
    return acc
  }, {} as Record<string, Prompt[]>)
}

function PromptRow({ prompt, onEdit }: { prompt: Prompt; onEdit: (p: Prompt) => void }) {
  const label = PROMPT_LABELS[prompt.name]
  const updatedDate = new Date(prompt.updatedAt).toLocaleDateString('en-AU', {
    day: 'numeric', month: 'short', year: 'numeric',
  })

  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3">
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2 flex-wrap">
          {label ? (
            <>
              <span className="text-sm font-medium text-orchard-bark">{label}</span>
              <code className="text-xs font-mono text-orchard-text-muted">{prompt.name}</code>
            </>
          ) : (
            <code className="text-sm font-mono bg-orchard-cream px-1.5 py-0.5 rounded text-orchard-bark">
              {prompt.name}
            </code>
          )}
        </div>
        {prompt.description && (
          <p className="text-xs text-orchard-text-muted mt-0.5">{prompt.description}</p>
        )}
        <div className="text-xs text-orchard-text-muted mt-1">
          {prompt.content.length.toLocaleString()} chars &middot; {updatedDate}
        </div>
      </div>
      <button
        onClick={() => onEdit(prompt)}
        className="flex items-center gap-1 rounded px-2.5 py-1.5 text-sm text-orchard-forest hover:bg-orchard-moss/10 transition-colors shrink-0"
      >
        <Edit2 className="h-3.5 w-3.5" />
        Edit
      </button>
    </div>
  )
}

function AgentSection({ prompts, onEdit }: { prompts: Prompt[]; onEdit: (p: Prompt) => void }) {
  const promptMap = new Map(prompts.map(p => [p.name, p]))
  const categorised = new Set<string>()

  return (
    <div className="space-y-1">
      {Object.entries(AGENT_SUBCATEGORIES).map(([key, cat]) => {
        const catPrompts = cat.prompts
          .map(name => promptMap.get(name))
          .filter((p): p is Prompt => !!p)
        catPrompts.forEach(p => categorised.add(p.name))
        if (catPrompts.length === 0) return null

        return (
          <div key={key}>
            <div className="px-4 py-2 bg-orchard-cream/50">
              <span className="text-xs font-semibold uppercase tracking-wider text-orchard-text-muted">
                {cat.label}
              </span>
              <span className="text-xs text-orchard-text-muted ml-2">&mdash; {cat.description}</span>
            </div>
            <div className="divide-y divide-orchard/50">
              {catPrompts.map(prompt => (
                <PromptRow key={prompt.id} prompt={prompt} onEdit={onEdit} />
              ))}
            </div>
          </div>
        )
      })}
      {/* Any uncategorised agent prompts (excluding hidden Facts mode prompts) */}
      {prompts.filter(p => !categorised.has(p.name) && !HIDDEN_AGENT_PROMPTS.has(p.name)).map(prompt => (
        <PromptRow key={prompt.id} prompt={prompt} onEdit={onEdit} />
      ))}
    </div>
  )
}

export default function PromptsPage() {
  const [prompts, setPrompts] = useState<Prompt[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editingPrompt, setEditingPrompt] = useState<Prompt | null>(null)
  const [editContent, setEditContent] = useState('')
  const [saving, setSaving] = useState(false)
  const [collapsedServices, setCollapsedServices] = useState<Set<string>>(new Set(['ragorch']))

  const fetchPrompts = async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await promptsApi.getPrompts()
      setPrompts(data)
    } catch (err) {
      setError('Failed to load prompts')
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchPrompts() }, [])

  const handleEdit = (prompt: Prompt) => {
    setEditingPrompt(prompt)
    setEditContent(prompt.content)
  }

  const handleSave = async () => {
    if (!editingPrompt) return
    setSaving(true)
    try {
      const updated = await promptsApi.updatePrompt(
        editingPrompt.service,
        editingPrompt.name,
        editContent
      )
      setPrompts(prompts.map(p => p.id === updated.id ? updated : p))
      setEditingPrompt(null)
      setEditContent('')
    } catch (err) {
      console.error('Failed to save prompt:', err)
      alert('Failed to save prompt')
    } finally {
      setSaving(false)
    }
  }

  const grouped = groupByService(prompts)
  // Render agent first, then others in consistent order
  const serviceOrder = ['agent', ...Object.keys(grouped).filter(s => s !== 'agent').sort()]

  return (
    <div className="flex min-h-screen flex-col bg-orchard-cream">
      <header className="sticky top-0 z-10 h-16 flex-shrink-0 border-b border-orchard bg-orchard-parchment px-6">
        <div className="flex h-full items-center justify-between">
          <div className="flex items-center gap-4">
            <NavToggle />
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orchard-forest text-white">
                <Leaf className="h-5 w-5" />
              </div>
              <div>
                <h1 className="heading-serif text-lg leading-tight">Prompts</h1>
                <p className="text-xs text-orchard-text-muted">System Prompts &amp; Templates</p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={fetchPrompts}
              disabled={loading}
              className="flex items-center gap-2 rounded-lg border border-orchard bg-white px-3 py-2 text-sm text-orchard-bark hover:bg-orchard-cream transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link
              href="/"
              className="flex items-center gap-2 rounded-lg border border-orchard bg-white px-3 py-2 text-sm text-orchard-bark hover:bg-orchard-cream transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Workspace
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-auto p-6">
        <div className="mx-auto max-w-5xl">
          {error && (
            <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <RefreshCw className="h-6 w-6 animate-spin text-orchard-sage" />
            </div>
          ) : (
            <div className="space-y-6">
              {serviceOrder.filter(s => grouped[s] && !HIDDEN_SERVICES.has(s)).map(service => {
                const config = SERVICE_CONFIG[service]
                const servicePrompts = grouped[service]
                const isCollapsed = collapsedServices.has(service)
                const isCollapsible = service !== 'agent'

                return (
                  <div key={service} className="rounded-lg border border-orchard bg-white overflow-hidden">
                    <div
                      className={`bg-orchard-parchment px-4 py-3 border-b border-orchard ${isCollapsible ? 'cursor-pointer hover:bg-orchard-cream/80 transition-colors' : ''}`}
                      onClick={isCollapsible ? () => setCollapsedServices(prev => {
                        const next = new Set(prev)
                        if (next.has(service)) next.delete(service)
                        else next.add(service)
                        return next
                      }) : undefined}
                    >
                      <div className="flex items-center gap-2">
                        {isCollapsible && (
                          isCollapsed
                            ? <ChevronRight className="h-4 w-4 text-orchard-sage" />
                            : <ChevronDown className="h-4 w-4 text-orchard-sage" />
                        )}
                        <div>
                          <h3 className="font-medium text-orchard-bark">
                            {config?.label || service}
                            {isCollapsed && <span className="text-xs font-normal text-orchard-text-muted ml-2">({servicePrompts.length} prompts)</span>}
                          </h3>
                          {config?.description && !isCollapsed && (
                            <p className="text-xs text-orchard-text-muted mt-0.5">{config.description}</p>
                          )}
                        </div>
                      </div>
                    </div>
                    {!isCollapsed && (
                      service === 'agent' ? (
                        <AgentSection prompts={servicePrompts} onEdit={handleEdit} />
                      ) : (
                        <div className="divide-y divide-orchard/50">
                          {servicePrompts.map(prompt => (
                            <PromptRow key={prompt.id} prompt={prompt} onEdit={handleEdit} />
                          ))}
                        </div>
                      )
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </main>

      {/* Edit Modal */}
      {editingPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-4xl max-h-[90vh] bg-white rounded-lg shadow-xl flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-orchard">
              <div>
                <h3 className="heading-serif text-lg">
                  {PROMPT_LABELS[editingPrompt.name] || editingPrompt.name}
                </h3>
                <p className="text-sm text-orchard-text-muted">
                  {SERVICE_CONFIG[editingPrompt.service]?.label || editingPrompt.service} &middot;{' '}
                  <code className="font-mono text-xs">{editingPrompt.name}</code>
                </p>
              </div>
              <button
                onClick={() => { setEditingPrompt(null); setEditContent('') }}
                className="p-2 rounded hover:bg-orchard-cream transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-6">
              {editingPrompt.description && (
                <p className="text-sm text-orchard-text-muted mb-4">{editingPrompt.description}</p>
              )}
              <textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                className="w-full h-96 font-mono text-sm p-4 border border-orchard rounded-lg focus:outline-none focus:ring-2 focus:ring-orchard-forest/20 resize-none"
                placeholder="Enter prompt content..."
              />
            </div>
            <div className="flex items-center justify-between px-6 py-4 border-t border-orchard bg-orchard-parchment">
              <span className="text-xs text-orchard-text-muted">
                {editContent.length.toLocaleString()} characters
              </span>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => { setEditingPrompt(null); setEditContent('') }}
                  disabled={saving}
                  className="px-4 py-2 text-sm text-orchard-bark hover:bg-white rounded transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving || editContent === editingPrompt.content}
                  className="flex items-center gap-2 px-4 py-2 text-sm text-white bg-orchard-forest rounded hover:bg-orchard-forest/90 transition-colors disabled:opacity-50"
                >
                  {saving ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
