'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { NavToggle } from '@/components/navigation/NavToggle'
import { Leaf, ArrowLeft, Edit2, Check, X, RefreshCw, Settings, FileText } from '@/components/ui/Icons'
import { ragOrchAPI, RAGorchSettings, Prompt } from '@/lib/api'

// Model chain definitions for display
const MODEL_CHAINS = [
  {
    id: 'classification',
    name: 'Classification',
    description: 'Page content type classification (print, handwritten, mixed, graphics, etc.)',
    fields: ['classificationModelPrimary', 'classificationModelSecondary', 'classificationModelTertiary'],
  },
  {
    id: 'markdown',
    name: 'Markdown Extraction',
    description: 'Extract text content as markdown from document pages',
    fields: ['markdownModelPrimary', 'markdownModelSecondary', 'markdownModelTertiary'],
  },
  {
    id: 'description',
    name: 'Extended Description',
    description: 'Generate descriptions for graphics-only pages',
    fields: ['descriptionModelPrimary', 'descriptionModelSecondary', 'descriptionModelTertiary'],
  },
  {
    id: 'ocr',
    name: 'VLM OCR',
    description: 'Vision-language model based OCR with bounding boxes',
    fields: ['ocrModelPrimary', 'ocrModelSecondary', 'ocrModelTertiary'],
  },
  {
    id: 'embedding',
    name: 'Embedding',
    description: 'Text embedding for semantic search',
    fields: ['embeddingModelPrimary', 'embeddingModelSecondary'],
  },
] as const

// Prompt name to display name mapping
const PROMPT_NAMES: Record<string, string> = {
  'page_classification': 'Page Classification',
  'vlm_markdown_print': 'VLM Markdown (Print)',
  'vlm_markdown_handwritten': 'VLM Markdown (Handwritten)',
  'vlm_markdown_mixed': 'VLM Markdown (Mixed)',
  'vlm_markdown_graphic_text': 'VLM Markdown (Graphics + Text)',
  'vlm_markdown_graphic': 'VLM Markdown (Graphics-Only)',
  'document_summarization': 'Document Summarization',
  'vlm_ocr_qwen': 'VLM OCR (Qwen)',
  'vlm_ocr_gemini': 'VLM OCR (Gemini)',
  'vlm_ocr_llama': 'VLM OCR (Llama)',
}

type FieldKey = keyof RAGorchSettings

export default function RAGorchManagementPage() {
  const [settings, setSettings] = useState<RAGorchSettings | null>(null)
  const [prompts, setPrompts] = useState<Prompt[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [editingPrompt, setEditingPrompt] = useState<Prompt | null>(null)
  const [editContent, setEditContent] = useState('')
  const [activeTab, setActiveTab] = useState<'models' | 'prompts' | 'settings'>('models')

  // Editable settings state
  const [editedSettings, setEditedSettings] = useState<Partial<RAGorchSettings>>({})

  const fetchConfig = async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await ragOrchAPI.getConfig()
      setSettings(data.settings)
      setPrompts(data.prompts)
      setEditedSettings({})
    } catch (err) {
      console.error('Failed to load RAGorch config:', err)
      setError('Failed to load RAGorch configuration')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchConfig()
  }, [])

  const handleSettingChange = (key: FieldKey, value: string | number) => {
    setEditedSettings(prev => ({ ...prev, [key]: value }))
  }

  const hasChanges = Object.keys(editedSettings).length > 0

  const handleSaveSettings = async () => {
    if (!hasChanges) return

    setSaving(true)
    try {
      const result = await ragOrchAPI.updateSettings(editedSettings)
      setSettings(result.settings)
      setEditedSettings({})
    } catch (err) {
      console.error('Failed to save settings:', err)
      alert('Failed to save settings')
    } finally {
      setSaving(false)
    }
  }

  const handleDiscardChanges = () => {
    setEditedSettings({})
  }

  const handleEditPrompt = (prompt: Prompt) => {
    setEditingPrompt(prompt)
    setEditContent(prompt.content)
  }

  const handleCancelPromptEdit = () => {
    setEditingPrompt(null)
    setEditContent('')
  }

  const handleSavePrompt = async () => {
    if (!editingPrompt) return

    setSaving(true)
    try {
      const updated = await ragOrchAPI.updatePrompt(editingPrompt.name, editContent)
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

  const getSettingValue = (key: FieldKey): string | number => {
    if (key in editedSettings) {
      return editedSettings[key] as string | number
    }
    return settings?.[key] ?? ''
  }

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
                <h1 className="heading-serif text-lg leading-tight">RAGorch Management</h1>
                <p className="text-xs text-orchard-text-muted">
                  Pipeline Configuration &amp; Prompts
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={fetchConfig}
              disabled={loading}
              className="flex items-center gap-2 rounded-lg border border-orchard bg-white px-3 py-2 text-sm text-orchard-bark hover:bg-orchard-cream transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <Link
              href="/"
              className="flex items-center gap-2 rounded-lg border border-orchard bg-white px-3 py-2 text-sm text-orchard-bark hover:bg-orchard-cream transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Workspace</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Tab Navigation */}
      <div className="border-b border-orchard bg-white px-6">
        <div className="flex gap-4">
          <button
            onClick={() => setActiveTab('models')}
            className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
              activeTab === 'models'
                ? 'border-orchard-forest text-orchard-forest'
                : 'border-transparent text-orchard-text-muted hover:text-orchard-bark'
            }`}
          >
            <span className="flex items-center gap-2">
              <Settings className="h-4 w-4" />
              Model Chains
            </span>
          </button>
          <button
            onClick={() => setActiveTab('prompts')}
            className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
              activeTab === 'prompts'
                ? 'border-orchard-forest text-orchard-forest'
                : 'border-transparent text-orchard-text-muted hover:text-orchard-bark'
            }`}
          >
            <span className="flex items-center gap-2">
              <FileText className="h-4 w-4" />
              Prompts
            </span>
          </button>
          <button
            onClick={() => setActiveTab('settings')}
            className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
              activeTab === 'settings'
                ? 'border-orchard-forest text-orchard-forest'
                : 'border-transparent text-orchard-text-muted hover:text-orchard-bark'
            }`}
          >
            <span className="flex items-center gap-2">
              <Settings className="h-4 w-4" />
              Settings
            </span>
          </button>
        </div>
      </div>

      {/* Main Content */}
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
            <>
              {/* Model Chains Tab */}
              {activeTab === 'models' && settings && (
                <div className="space-y-6">
                  <div className="mb-6">
                    <h2 className="heading-serif text-2xl mb-2">Model Fallback Chains</h2>
                    <p className="text-orchard-text-muted">
                      Configure which models to use for each pipeline stage. Models are tried in order: primary, secondary, tertiary.
                    </p>
                  </div>

                  {MODEL_CHAINS.map(chain => (
                    <div key={chain.id} className="rounded-lg border border-orchard bg-white overflow-hidden">
                      <div className="bg-orchard-parchment px-4 py-3 border-b border-orchard">
                        <h3 className="font-medium text-orchard-bark">{chain.name}</h3>
                        <p className="text-sm text-orchard-text-muted">{chain.description}</p>
                      </div>
                      <div className="p-4 grid gap-4 md:grid-cols-3">
                        {chain.fields.map((field, idx) => (
                          <div key={field}>
                            <label className="block text-xs text-orchard-text-muted mb-1">
                              {idx === 0 ? 'Primary' : idx === 1 ? 'Secondary' : 'Tertiary'}
                            </label>
                            <input
                              type="text"
                              value={getSettingValue(field as FieldKey) as string}
                              onChange={(e) => handleSettingChange(field as FieldKey, e.target.value)}
                              className="w-full rounded border border-orchard bg-orchard-parchment px-3 py-2 text-sm text-orchard-bark focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
                              placeholder="model/name"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}

                  {/* Save/Discard buttons */}
                  {hasChanges && (
                    <div className="flex items-center justify-end gap-3 pt-4 border-t border-orchard">
                      <button
                        onClick={handleDiscardChanges}
                        disabled={saving}
                        className="px-4 py-2 text-sm text-orchard-bark hover:bg-orchard-cream rounded transition-colors disabled:opacity-50"
                      >
                        Discard Changes
                      </button>
                      <button
                        onClick={handleSaveSettings}
                        disabled={saving}
                        className="flex items-center gap-2 px-4 py-2 text-sm text-white bg-orchard-forest rounded hover:bg-orchard-forest/90 transition-colors disabled:opacity-50"
                      >
                        {saving ? (
                          <RefreshCw className="h-4 w-4 animate-spin" />
                        ) : (
                          <Check className="h-4 w-4" />
                        )}
                        Save Changes
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Prompts Tab */}
              {activeTab === 'prompts' && (
                <div className="space-y-6">
                  <div className="mb-6">
                    <h2 className="heading-serif text-2xl mb-2">Pipeline Prompts</h2>
                    <p className="text-orchard-text-muted">
                      Edit the prompts used by RAGorch for page classification, transcription, and summarization.
                      Changes require a RAGorch service restart to take effect.
                    </p>
                  </div>

                  <div className="rounded-lg border border-orchard bg-white overflow-hidden">
                    <div className="bg-orchard-parchment px-4 py-3 border-b border-orchard">
                      <h3 className="font-medium text-orchard-bark">RAGorch Prompts</h3>
                    </div>
                    <div className="divide-y divide-orchard">
                      {prompts.map(prompt => (
                        <div key={prompt.id} className="p-4">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-orchard-bark">
                                  {PROMPT_NAMES[prompt.name] || prompt.name}
                                </span>
                                <code className="text-xs font-mono bg-orchard-cream px-2 py-0.5 rounded text-orchard-text-muted">
                                  {prompt.name}
                                </code>
                              </div>
                              {prompt.description && (
                                <p className="text-sm text-orchard-text-muted mt-1">
                                  {prompt.description}
                                </p>
                              )}
                              <div className="mt-2 text-sm text-orchard-bark">
                                <span className="text-orchard-text-muted">
                                  {prompt.content.length.toLocaleString()} characters
                                </span>
                                <span className="text-orchard-text-muted mx-2">|</span>
                                <span className="text-orchard-text-muted">
                                  Updated {new Date(prompt.updatedAt).toLocaleDateString()}
                                </span>
                              </div>
                            </div>
                            <button
                              onClick={() => handleEditPrompt(prompt)}
                              className="flex items-center gap-1 rounded px-3 py-1.5 text-sm text-orchard-forest hover:bg-orchard-moss/10 transition-colors"
                            >
                              <Edit2 className="h-4 w-4" />
                              Edit
                            </button>
                          </div>
                        </div>
                      ))}
                      {prompts.length === 0 && (
                        <div className="p-8 text-center text-orchard-text-muted">
                          No RAGorch prompts found. They may not have been seeded yet.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Settings Tab */}
              {activeTab === 'settings' && settings && (
                <div className="space-y-6">
                  <div className="mb-6">
                    <h2 className="heading-serif text-2xl mb-2">Pipeline Settings</h2>
                    <p className="text-orchard-text-muted">
                      Configure thresholds and behavior for the document processing pipeline.
                    </p>
                  </div>

                  <div className="rounded-lg border border-orchard bg-white overflow-hidden">
                    <div className="bg-orchard-parchment px-4 py-3 border-b border-orchard">
                      <h3 className="font-medium text-orchard-bark">OCR Settings</h3>
                    </div>
                    <div className="p-4 grid gap-4 md:grid-cols-2">
                      <div>
                        <label className="block text-sm font-medium text-orchard-bark mb-1">
                          OCR Backend
                        </label>
                        <select
                          value={getSettingValue('ocrBackend') as string}
                          onChange={(e) => handleSettingChange('ocrBackend', e.target.value)}
                          className="w-full rounded border border-orchard bg-orchard-parchment px-3 py-2 text-sm text-orchard-bark focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
                        >
                          <option value="paddle">PaddleOCR (Default)</option>
                          <option value="vlm">VLM-based OCR</option>
                        </select>
                        <p className="text-xs text-orchard-text-muted mt-1">
                          PaddleOCR is faster, VLM provides bounding boxes for span highlighting
                        </p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-orchard-bark mb-1">
                          Character Threshold
                        </label>
                        <input
                          type="number"
                          value={getSettingValue('charThreshold') as number}
                          onChange={(e) => handleSettingChange('charThreshold', parseInt(e.target.value) || 150)}
                          className="w-full rounded border border-orchard bg-orchard-parchment px-3 py-2 text-sm text-orchard-bark focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
                          min={0}
                        />
                        <p className="text-xs text-orchard-text-muted mt-1">
                          Minimum mechanical text characters before skipping OCR consideration
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-orchard bg-white overflow-hidden">
                    <div className="bg-orchard-parchment px-4 py-3 border-b border-orchard">
                      <h3 className="font-medium text-orchard-bark">Cross-Validation</h3>
                    </div>
                    <div className="p-4">
                      <div className="max-w-md">
                        <label className="block text-sm font-medium text-orchard-bark mb-1">
                          Similarity Threshold
                        </label>
                        <input
                          type="number"
                          step="0.05"
                          min="0"
                          max="1"
                          value={getSettingValue('similarityThreshold') as number}
                          onChange={(e) => handleSettingChange('similarityThreshold', parseFloat(e.target.value) || 0.6)}
                          className="w-full rounded border border-orchard bg-orchard-parchment px-3 py-2 text-sm text-orchard-bark focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
                        />
                        <p className="text-xs text-orchard-text-muted mt-1">
                          Jaccard token similarity threshold for cross-validation. Below this triggers OCR.
                          Default: 0.60 (60% overlap required)
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Save/Discard buttons */}
                  {hasChanges && (
                    <div className="flex items-center justify-end gap-3 pt-4 border-t border-orchard">
                      <button
                        onClick={handleDiscardChanges}
                        disabled={saving}
                        className="px-4 py-2 text-sm text-orchard-bark hover:bg-orchard-cream rounded transition-colors disabled:opacity-50"
                      >
                        Discard Changes
                      </button>
                      <button
                        onClick={handleSaveSettings}
                        disabled={saving}
                        className="flex items-center gap-2 px-4 py-2 text-sm text-white bg-orchard-forest rounded hover:bg-orchard-forest/90 transition-colors disabled:opacity-50"
                      >
                        {saving ? (
                          <RefreshCw className="h-4 w-4 animate-spin" />
                        ) : (
                          <Check className="h-4 w-4" />
                        )}
                        Save Changes
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {/* Edit Prompt Modal */}
      {editingPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-4xl max-h-[90vh] bg-white rounded-lg shadow-xl flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-orchard">
              <div>
                <h3 className="heading-serif text-lg">Edit Prompt</h3>
                <p className="text-sm text-orchard-text-muted">
                  {PROMPT_NAMES[editingPrompt.name] || editingPrompt.name}
                </p>
              </div>
              <button
                onClick={handleCancelPromptEdit}
                className="p-2 rounded hover:bg-orchard-cream transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-6">
              {editingPrompt.description && (
                <p className="text-sm text-orchard-text-muted mb-4">
                  {editingPrompt.description}
                </p>
              )}
              <textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                className="w-full h-96 font-mono text-sm p-4 border border-orchard rounded-lg focus:outline-none focus:ring-2 focus:ring-orchard-forest/20 resize-none"
                placeholder="Enter prompt content..."
              />
            </div>
            <div className="flex items-center justify-between px-6 py-4 border-t border-orchard bg-orchard-parchment">
              <p className="text-xs text-orchard-text-muted">
                Changes require RAGorch service restart to take effect
              </p>
              <div className="flex items-center gap-3">
                <button
                  onClick={handleCancelPromptEdit}
                  disabled={saving}
                  className="px-4 py-2 text-sm text-orchard-bark hover:bg-white rounded transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSavePrompt}
                  disabled={saving || editContent === editingPrompt.content}
                  className="flex items-center gap-2 px-4 py-2 text-sm text-white bg-orchard-forest rounded hover:bg-orchard-forest/90 transition-colors disabled:opacity-50"
                >
                  {saving ? (
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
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
