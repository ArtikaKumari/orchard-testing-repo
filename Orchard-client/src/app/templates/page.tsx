'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { NavToggle } from '@/components/navigation/NavToggle'
import {
  Leaf, ChevronDown, ChevronRight, Save, Loader, Plus, X, Trash2,
} from '@/components/ui/Icons'
import {
  reportsAPI,
  templateFieldsAPI,
  ReportTemplate,
  TemplateFieldDefinition,
} from '@/lib/api'
import { cn } from '@/lib/utils'

// ─── Section Editor (inline JSONB editing) ───────────────────────────────────

interface SectionItem {
  code: string
  display_name: string
  display_order: number
}

function SectionsEditor({
  sections,
  onChange,
}: {
  sections: SectionItem[]
  onChange: (sections: SectionItem[]) => void
}) {
  const [newCode, setNewCode] = useState('')
  const [newName, setNewName] = useState('')

  const addSection = () => {
    if (!newCode.trim() || !newName.trim()) return
    const order = sections.length > 0 ? Math.max(...sections.map(s => s.display_order)) + 1 : 1
    onChange([...sections, { code: newCode.trim(), display_name: newName.trim(), display_order: order }])
    setNewCode('')
    setNewName('')
  }

  const removeSection = (code: string) => {
    onChange(sections.filter(s => s.code !== code))
  }

  const moveSection = (idx: number, dir: -1 | 1) => {
    const next = sections.map(s => ({ ...s }))
    const swap = idx + dir
    if (swap < 0 || swap >= next.length) return
    ;[next[idx], next[swap]] = [next[swap], next[idx]]
    next.forEach((s, i) => (s.display_order = i + 1))
    onChange(next)
  }

  return (
    <div className="space-y-2">
      {sections
        .sort((a, b) => a.display_order - b.display_order)
        .map((section, idx) => (
          <div key={section.code} className="flex items-center gap-2 px-3 py-2 rounded-lg border border-orchard bg-orchard-cream/50">
            <span className="text-xs text-orchard-sage w-6 text-center">{idx + 1}</span>
            <span className="flex-1 text-sm text-orchard-bark">{section.display_name}</span>
            <span className="text-xs text-orchard-text-muted font-mono">{section.code}</span>
            <div className="flex items-center gap-0.5">
              <button onClick={() => moveSection(idx, -1)} disabled={idx === 0} className="p-1 text-orchard-sage hover:text-orchard-forest disabled:opacity-30">
                <ChevronRight className="h-3 w-3 -rotate-90" />
              </button>
              <button onClick={() => moveSection(idx, 1)} disabled={idx === sections.length - 1} className="p-1 text-orchard-sage hover:text-orchard-forest disabled:opacity-30">
                <ChevronRight className="h-3 w-3 rotate-90" />
              </button>
              <button onClick={() => removeSection(section.code)} className="p-1 text-orchard-sage hover:text-red-600">
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
        ))}
      <div className="flex items-center gap-2">
        <input
          value={newCode}
          onChange={e => setNewCode(e.target.value.replace(/[^a-z0-9_-]/g, ''))}
          placeholder="section-code"
          className="flex-1 rounded-lg border border-orchard bg-white px-3 py-1.5 text-xs text-orchard-bark placeholder:text-orchard-text-muted focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
        />
        <input
          value={newName}
          onChange={e => setNewName(e.target.value)}
          placeholder="Display Name"
          className="flex-1 rounded-lg border border-orchard bg-white px-3 py-1.5 text-xs text-orchard-bark placeholder:text-orchard-text-muted focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
        />
        <button
          onClick={addSection}
          disabled={!newCode.trim() || !newName.trim()}
          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-orchard-forest text-white hover:bg-orchard-forest/90 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Add
        </button>
      </div>
    </div>
  )
}

// ─── Field Definitions Editor ────────────────────────────────────────────────

function FieldsEditor({ templateCode }: { templateCode: string }) {
  const [fields, setFields] = useState<TemplateFieldDefinition[]>([])
  const [loading, setLoading] = useState(true)
  const [newFieldCode, setNewFieldCode] = useState('')
  const [newFieldName, setNewFieldName] = useState('')
  const [newFieldType, setNewFieldType] = useState<TemplateFieldDefinition['fieldType']>('text')
  const [newFieldGroup, setNewFieldGroup] = useState('')

  const loadFields = useCallback(async () => {
    setLoading(true)
    try {
      const list = await templateFieldsAPI.list(templateCode)
      setFields(list)
    } catch (err) {
      console.error('Failed to load fields:', err)
    } finally {
      setLoading(false)
    }
  }, [templateCode])

  useEffect(() => { loadFields() }, [loadFields])

  const handleAddField = async () => {
    if (!newFieldCode.trim() || !newFieldName.trim()) return
    try {
      await templateFieldsAPI.create({
        templateCode,
        fieldCode: newFieldCode.trim(),
        fieldType: newFieldType,
        displayName: newFieldName.trim(),
        groupName: newFieldGroup.trim() || undefined,
        displayOrder: fields.length + 1,
      })
      setNewFieldCode('')
      setNewFieldName('')
      setNewFieldGroup('')
      await loadFields()
    } catch (err) {
      console.error('Failed to add field:', err)
    }
  }

  const handleDeleteField = async (fieldId: string) => {
    if (!window.confirm('Delete this field definition? Existing report data will be orphaned.')) return
    try {
      await templateFieldsAPI.remove(fieldId)
      await loadFields()
    } catch (err) {
      console.error('Failed to delete field:', err)
    }
  }

  if (loading) {
    return <div className="flex justify-center py-4"><Loader className="h-4 w-4 animate-spin text-orchard-sage" /></div>
  }

  // Group fields by groupName
  const groups: Record<string, TemplateFieldDefinition[]> = {}
  for (const field of fields) {
    const group = field.groupName || 'Other'
    if (!groups[group]) groups[group] = []
    groups[group].push(field)
  }

  return (
    <div className="space-y-4">
      {Object.entries(groups).map(([groupName, groupFields]) => (
        <div key={groupName}>
          <h5 className="text-[10px] font-semibold text-orchard-text-muted uppercase tracking-wider mb-1 px-1">{groupName}</h5>
          <div className="space-y-1">
            {groupFields.map(field => (
              <div key={field.id} className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-orchard bg-orchard-cream/50">
                <span className="flex-1 text-sm text-orchard-bark">{field.displayName}</span>
                <span className="text-xs text-orchard-text-muted font-mono">{field.fieldCode}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-orchard-cream text-orchard-sage">{field.fieldType}</span>
                {field.required && <span className="text-[10px] px-1 py-0.5 rounded bg-red-50 text-red-500">req</span>}
                <button onClick={() => handleDeleteField(field.id)} className="p-1 text-orchard-sage hover:text-red-600">
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ))}

      {/* Add new field */}
      <div className="border-t border-orchard pt-3 space-y-2">
        <p className="text-xs font-medium text-orchard-text-muted">Add Field Definition</p>
        <div className="grid grid-cols-2 gap-2">
          <input value={newFieldCode} onChange={e => setNewFieldCode(e.target.value)} placeholder="field_code" className="rounded-lg border border-orchard bg-white px-3 py-1.5 text-xs text-orchard-bark placeholder:text-orchard-text-muted focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage" />
          <input value={newFieldName} onChange={e => setNewFieldName(e.target.value)} placeholder="Display Name" className="rounded-lg border border-orchard bg-white px-3 py-1.5 text-xs text-orchard-bark placeholder:text-orchard-text-muted focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage" />
          <select value={newFieldType} onChange={e => setNewFieldType(e.target.value as TemplateFieldDefinition['fieldType'])} className="rounded-lg border border-orchard bg-white px-3 py-1.5 text-xs text-orchard-bark focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage">
            <option value="text">text</option>
            <option value="textarea">textarea</option>
            <option value="date">date</option>
            <option value="select">select</option>
            <option value="question_list">question_list</option>
            <option value="content_section">content_section</option>
          </select>
          <input value={newFieldGroup} onChange={e => setNewFieldGroup(e.target.value)} placeholder="Group Name (optional)" className="rounded-lg border border-orchard bg-white px-3 py-1.5 text-xs text-orchard-bark placeholder:text-orchard-text-muted focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage" />
        </div>
        <button
          onClick={handleAddField}
          disabled={!newFieldCode.trim() || !newFieldName.trim()}
          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-orchard-forest text-white hover:bg-orchard-forest/90 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Add Field
        </button>
      </div>
    </div>
  )
}

// ─── Template Editor (Accordion) ─────────────────────────────────────────────

interface TemplateEditorProps {
  template: ReportTemplate
  isExpanded: boolean
  onToggle: () => void
  onSaved: () => void
  onDeleted: () => void
}

function TemplateEditor({ template, isExpanded, onToggle, onSaved, onDeleted }: TemplateEditorProps) {
  const [displayName, setDisplayName] = useState(template.displayName)
  const [description, setDescription] = useState(template.description || '')
  const [sections, setSections] = useState<SectionItem[]>(template.defaultSections || [])
  const [activeTab, setActiveTab] = useState<'sections' | 'fields'>('sections')
  const [isSaving, setIsSaving] = useState(false)
  const [hasChanges, setHasChanges] = useState(false)

  useEffect(() => {
    const changed =
      displayName !== template.displayName ||
      description !== (template.description || '') ||
      JSON.stringify(sections) !== JSON.stringify(template.defaultSections || [])
    setHasChanges(changed)
  }, [displayName, description, sections, template])

  const handleSave = async () => {
    setIsSaving(true)
    try {
      await reportsAPI.updateTemplate(template.code, {
        displayName,
        description: description || undefined,
        defaultSections: sections,
      })
      setHasChanges(false)
      onSaved()
    } catch (err) {
      console.error('Failed to save template:', err)
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!window.confirm(`Delete template "${template.displayName}"? This cannot be undone.`)) return
    try {
      await reportsAPI.deleteTemplate(template.code)
      onDeleted()
    } catch (err: any) {
      alert(err?.response?.data?.error || 'Failed to delete template')
    }
  }

  const isDefault = template.code === 'medicolegal-standard'

  return (
    <div className="rounded-xl border border-orchard bg-white overflow-hidden">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-orchard-cream/50 transition-colors"
      >
        <div className="flex items-center gap-3">
          {isExpanded ? <ChevronDown className="h-4 w-4 text-orchard-sage" /> : <ChevronRight className="h-4 w-4 text-orchard-sage" />}
          <div className="text-left">
            <span className="text-sm font-medium text-orchard-bark">{template.displayName}</span>
            <span className="ml-2 text-xs text-orchard-text-muted font-mono">{template.code}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isDefault && <span className="text-[10px] px-2 py-0.5 rounded-full bg-orchard-moss/20 text-orchard-forest">default</span>}
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-orchard-cream text-orchard-text-muted">
            {(template.defaultSections || []).length} sections
          </span>
          {hasChanges && <span className="w-2 h-2 rounded-full bg-amber-400" />}
        </div>
      </button>

      {isExpanded && (
        <div className="border-t border-orchard px-4 py-4 space-y-4">
          {/* Name + Description */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-orchard-text-muted mb-1 block">Display Name</label>
              <input
                value={displayName}
                onChange={e => setDisplayName(e.target.value)}
                className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm text-orchard-bark focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-orchard-text-muted mb-1 block">Description</label>
              <input
                value={description}
                onChange={e => setDescription(e.target.value)}
                className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm text-orchard-bark focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
              />
            </div>
          </div>

          {/* Tabs */}
          <div className="flex gap-1 border-b border-orchard">
            <button
              onClick={() => setActiveTab('sections')}
              className={cn(
                'px-3 py-1.5 text-xs font-medium border-b-2 -mb-px transition-colors',
                activeTab === 'sections' ? 'border-orchard-forest text-orchard-forest' : 'border-transparent text-orchard-text-muted hover:text-orchard-bark'
              )}
            >
              Sections
            </button>
            <button
              onClick={() => setActiveTab('fields')}
              className={cn(
                'px-3 py-1.5 text-xs font-medium border-b-2 -mb-px transition-colors',
                activeTab === 'fields' ? 'border-orchard-forest text-orchard-forest' : 'border-transparent text-orchard-text-muted hover:text-orchard-bark'
              )}
            >
              Field Definitions
            </button>
          </div>

          {/* Tab Content */}
          {activeTab === 'sections' ? (
            <SectionsEditor sections={sections} onChange={setSections} />
          ) : (
            <FieldsEditor templateCode={template.code} />
          )}

          {/* Actions */}
          <div className="flex items-center justify-between pt-2 border-t border-orchard">
            <div className="flex items-center gap-2">
              {!isDefault && (
                <button onClick={handleDelete} className="px-3 py-1.5 text-xs font-medium rounded-lg text-red-600 hover:bg-red-50 transition-colors">
                  Delete Template
                </button>
              )}
            </div>
            <button
              onClick={handleSave}
              disabled={!hasChanges || isSaving}
              className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-lg bg-orchard-forest text-white hover:bg-orchard-forest/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isSaving ? <Loader className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
              Save Changes
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Create Template Modal ───────────────────────────────────────────────────

function CreateTemplateModal({
  templates,
  onClose,
  onCreated,
}: {
  templates: ReportTemplate[]
  onClose: () => void
  onCreated: () => void
}) {
  const [mode, setMode] = useState<'new' | 'clone'>('new')
  const [code, setCode] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [sourceCode, setSourceCode] = useState(templates[0]?.code || '')
  const [isCreating, setIsCreating] = useState(false)

  const handleCreate = async () => {
    if (!code.trim() || !displayName.trim()) return
    setIsCreating(true)
    try {
      if (mode === 'clone' && sourceCode) {
        await reportsAPI.cloneTemplate(sourceCode, {
          newCode: code.trim(),
          newDisplayName: displayName.trim(),
        })
      } else {
        await reportsAPI.createTemplate({
          code: code.trim(),
          displayName: displayName.trim(),
          defaultSections: [],
        })
      }
      onCreated()
      onClose()
    } catch (err: any) {
      alert(err?.response?.data?.error || 'Failed to create template')
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-lg w-full max-w-md mx-4 p-6" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-orchard-bark">New Template</h3>
          <button onClick={onClose} className="p-1 rounded hover:bg-orchard-cream text-orchard-sage"><X className="h-4 w-4" /></button>
        </div>

        {/* Mode selector */}
        <div className="flex gap-2 mb-4">
          <button
            onClick={() => setMode('new')}
            className={cn('flex-1 py-2 text-xs font-medium rounded-lg border', mode === 'new' ? 'border-orchard-forest bg-orchard-forest/10 text-orchard-forest' : 'border-orchard text-orchard-text-muted hover:bg-orchard-cream')}
          >
            Blank Template
          </button>
          <button
            onClick={() => setMode('clone')}
            className={cn('flex-1 py-2 text-xs font-medium rounded-lg border', mode === 'clone' ? 'border-orchard-forest bg-orchard-forest/10 text-orchard-forest' : 'border-orchard text-orchard-text-muted hover:bg-orchard-cream')}
          >
            Clone Existing
          </button>
        </div>

        <div className="space-y-3">
          {mode === 'clone' && (
            <div>
              <label className="text-xs font-medium text-orchard-text-muted mb-1 block">Source Template</label>
              <select
                value={sourceCode}
                onChange={e => setSourceCode(e.target.value)}
                className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm text-orchard-bark focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
              >
                {templates.map(t => <option key={t.code} value={t.code}>{t.displayName}</option>)}
              </select>
            </div>
          )}
          <div>
            <label className="text-xs font-medium text-orchard-text-muted mb-1 block">Template Code</label>
            <input
              value={code}
              onChange={e => setCode(e.target.value.replace(/[^a-z0-9-]/g, ''))}
              placeholder="my-template"
              className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm text-orchard-bark placeholder:text-orchard-text-muted focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage font-mono"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-orchard-text-muted mb-1 block">Display Name</label>
            <input
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              placeholder="My Report Template"
              className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm text-orchard-bark placeholder:text-orchard-text-muted focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 mt-6">
          <button onClick={onClose} className="px-4 py-2 text-sm text-orchard-text-muted hover:text-orchard-bark">Cancel</button>
          <button
            onClick={handleCreate}
            disabled={!code.trim() || !displayName.trim() || isCreating}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-orchard-forest text-white hover:bg-orchard-forest/90 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isCreating ? 'Creating...' : mode === 'clone' ? 'Clone Template' : 'Create Template'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Main Page ───────────────────────────────────────────────────────────────

export default function TemplatesPage() {
  const [templates, setTemplates] = useState<ReportTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [expandedCode, setExpandedCode] = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)

  const loadTemplates = useCallback(async () => {
    setLoading(true)
    try {
      const list = await reportsAPI.listTemplates()
      setTemplates(list)
    } catch (err) {
      console.error('Failed to load templates:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadTemplates() }, [loadTemplates])

  return (
    <div className="flex min-h-screen flex-col bg-orchard-cream">
      {/* Header */}
      <header className="sticky top-0 z-10 h-16 flex-shrink-0 border-b border-orchard bg-orchard-parchment px-6">
        <div className="flex h-full items-center justify-between">
          <div className="flex items-center gap-4">
            <NavToggle />
            <Link href="/" className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orchard-forest text-white">
                <Leaf className="h-4 w-4" />
              </div>
              <span className="heading-serif text-lg">Orchard AI</span>
            </Link>
            <span className="text-orchard-text-muted">/</span>
            <span className="text-sm font-medium text-orchard-bark">Report Templates</span>
          </div>
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-1.5 rounded-lg bg-orchard-forest px-3 py-1.5 text-sm font-medium text-white hover:bg-orchard-forest/90 transition-colors"
          >
            <Plus className="h-4 w-4" />
            New Template
          </button>
        </div>
      </header>

      {/* Content */}
      <main className="flex-1 overflow-auto p-6">
        <div className="mx-auto max-w-4xl space-y-3">
          {loading ? (
            <div className="flex justify-center py-12">
              <Loader className="h-6 w-6 animate-spin text-orchard-sage" />
            </div>
          ) : templates.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-orchard-text-muted">No templates found.</p>
            </div>
          ) : (
            templates.map(template => (
              <TemplateEditor
                key={template.code}
                template={template}
                isExpanded={expandedCode === template.code}
                onToggle={() => setExpandedCode(expandedCode === template.code ? null : template.code)}
                onSaved={loadTemplates}
                onDeleted={loadTemplates}
              />
            ))
          )}
        </div>
      </main>

      {/* Create Modal */}
      {showCreate && (
        <CreateTemplateModal
          templates={templates}
          onClose={() => setShowCreate(false)}
          onCreated={loadTemplates}
        />
      )}
    </div>
  )
}
