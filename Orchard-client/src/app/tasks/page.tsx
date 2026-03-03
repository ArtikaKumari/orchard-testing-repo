'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { NavToggle } from '@/components/navigation/NavToggle'
import { Leaf, ArrowLeft, ChevronDown, ChevronRight, Save, Loader, Plus, X, Search } from '@/components/ui/Icons'
import { taskDefinitionsAPI, TaskDefinition, CreateTaskDefinitionPayload } from '@/lib/api'
import { cn } from '@/lib/utils'

interface TaskEditorProps {
  task: TaskDefinition
  isExpanded: boolean
  onToggle: () => void
  onSave: (code: string, updates: Partial<TaskDefinition>) => Promise<void>
}

function TaskEditor({ task, isExpanded, onToggle, onSave }: TaskEditorProps) {
  const [displayName, setDisplayName] = useState(task.displayName)
  const [userPrompt, setUserPrompt] = useState(task.defaultUserPrompt)
  const [taskPrompt, setTaskPrompt] = useState(task.promptTemplate)
  const settings = task.settings || {}
  const initQueries = ((settings.searchQueries as string[] | undefined) || []).join('\n')
  const initMaxPages = (settings.maxPages as number | undefined) ?? 50
  const [searchQueries, setSearchQueries] = useState(initQueries)
  const [maxPages, setMaxPages] = useState(initMaxPages)
  const [isSaving, setIsSaving] = useState(false)
  const [hasChanges, setHasChanges] = useState(false)

  useEffect(() => {
    const changed =
      displayName !== task.displayName ||
      userPrompt !== task.defaultUserPrompt ||
      taskPrompt !== task.promptTemplate ||
      searchQueries !== initQueries ||
      maxPages !== initMaxPages
    setHasChanges(changed)
  }, [displayName, userPrompt, taskPrompt, searchQueries, maxPages, task, initQueries, initMaxPages])

  const handleSave = async () => {
    setIsSaving(true)
    try {
      const newQueries = searchQueries
        .split('\n')
        .map(q => q.trim())
        .filter(q => q.length > 0)
      await onSave(task.code, {
        displayName,
        defaultUserPrompt: userPrompt,
        promptTemplate: taskPrompt,
        settings: {
          ...(task.settings || {}),
          searchQueries: newQueries,
          maxPages,
        },
      })
      setHasChanges(false)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="rounded-xl border border-orchard bg-white overflow-hidden">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-orchard-cream/50 transition-colors"
      >
        <div className="flex items-center gap-3">
          {isExpanded ? (
            <ChevronDown className="h-4 w-4 text-orchard-sage" />
          ) : (
            <ChevronRight className="h-4 w-4 text-orchard-sage" />
          )}
          <div className="text-left">
            <h3 className="font-medium text-orchard-bark">{task.displayName}</h3>
            <p className="text-xs text-orchard-text-muted">
              {task.code}
              {!isExpanded && (settings.searchQueries as string[] | undefined)?.length ? (
                <span className="ml-2">&middot; {(settings.searchQueries as string[]).length} queries &middot; max {initMaxPages} pages</span>
              ) : null}
            </p>
          </div>
        </div>
        {hasChanges && (
          <span className="text-xs text-amber-600 bg-amber-50 px-2 py-0.5 rounded">
            Unsaved changes
          </span>
        )}
      </button>

      {isExpanded && (
        <div className="border-t border-orchard p-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-orchard-text-muted mb-1">
              Display Name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-orchard-text-muted mb-1">
              User-Visible Prompt
              <span className="font-normal text-orchard-sage ml-1">
                (shown in chat window when task is selected)
              </span>
            </label>
            <textarea
              value={userPrompt}
              onChange={(e) => setUserPrompt(e.target.value)}
              rows={2}
              className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage resize-none"
              placeholder="e.g., Please give details of initial and subsequent treatment."
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-orchard-text-muted mb-1">
              Task Prompt
              <span className="font-normal text-orchard-sage ml-1">
                (section-specific instructions composed into the system prompt)
              </span>
            </label>
            <textarea
              value={taskPrompt}
              onChange={(e) => setTaskPrompt(e.target.value)}
              rows={12}
              className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm font-mono focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage resize-y"
              placeholder="Enter the task-specific instructions..."
            />
            <p className="mt-1 text-xs text-orchard-text-muted">
              {taskPrompt.length.toLocaleString()} characters
            </p>
          </div>

          <div className="border-t border-orchard pt-4">
            <div className="flex items-center gap-2 mb-3">
              <Search className="h-4 w-4 text-orchard-sage" />
              <label className="text-xs font-medium text-orchard-text-muted uppercase tracking-wider">
                Search Settings
              </label>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-orchard-text-muted mb-1">
                  Search Queries <span className="font-normal">(one per line)</span>
                </label>
                <textarea
                  value={searchQueries}
                  onChange={(e) => setSearchQueries(e.target.value)}
                  rows={Math.max(3, searchQueries.split('\n').length + 1)}
                  className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm font-mono focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage resize-y"
                  placeholder="Enter search queries, one per line..."
                />
                <p className="mt-1 text-xs text-orchard-text-muted">
                  {searchQueries.split('\n').filter(q => q.trim()).length} queries
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-orchard-text-muted mb-1">
                  Max Pages
                </label>
                <input
                  type="number"
                  min={10}
                  max={200}
                  value={maxPages}
                  onChange={(e) => setMaxPages(Math.max(10, Math.min(200, parseInt(e.target.value) || 10)))}
                  className="w-24 rounded-lg border border-orchard bg-white px-3 py-2 text-sm focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
                />
                <span className="text-xs text-orchard-text-muted ml-2">10&ndash;200</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              onClick={handleSave}
              disabled={!hasChanges || isSaving}
              className={cn(
                'flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors',
                hasChanges
                  ? 'bg-orchard-forest text-white hover:bg-orchard-forest/90'
                  : 'bg-orchard-cream text-orchard-text-muted cursor-not-allowed'
              )}
            >
              {isSaving ? (
                <>
                  <Loader className="h-4 w-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

interface CreateTaskFormProps {
  onClose: () => void
  onCreate: (task: TaskDefinition) => void
}

function CreateTaskForm({ onClose, onCreate }: CreateTaskFormProps) {
  const [code, setCode] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [userPrompt, setUserPrompt] = useState('')
  const [taskPrompt, setTaskPrompt] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isValid = code.trim() && displayName.trim() && userPrompt.trim() && taskPrompt.trim()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isValid) return

    setIsCreating(true)
    setError(null)

    try {
      const payload: CreateTaskDefinitionPayload = {
        code: code.toLowerCase().replace(/\s+/g, '-'),
        displayName: displayName.trim(),
        promptTemplate: taskPrompt.trim(),
        defaultUserPrompt: userPrompt.trim(),
        isSheldon: true,
      }
      const newTask = await taskDefinitionsAPI.create(payload)
      onCreate(newTask)
      onClose()
    } catch (err) {
      console.error('Failed to create task:', err)
      if (err instanceof Error && err.message.includes('409')) {
        setError('A task with this code already exists')
      } else {
        setError('Failed to create task. Please try again.')
      }
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-auto bg-white rounded-xl shadow-xl m-4">
        <div className="flex items-center justify-between border-b border-orchard px-4 py-3">
          <h3 className="font-medium text-orchard-bark">Create New Task</h3>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-orchard-sage hover:bg-orchard-cream hover:text-orchard-forest"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {error && (
            <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-orchard-text-muted mb-1">
                Code <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                placeholder="e.g., causation-analysis"
                className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
              />
              <p className="mt-1 text-xs text-orchard-text-muted">
                Lowercase with hyphens only
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-orchard-text-muted mb-1">
                Display Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g., Causation Analysis"
                className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-orchard-text-muted mb-1">
              User-Visible Prompt <span className="text-red-500">*</span>
              <span className="font-normal text-orchard-sage ml-1">
                (shown in chat window)
              </span>
            </label>
            <textarea
              value={userPrompt}
              onChange={(e) => setUserPrompt(e.target.value)}
              rows={2}
              placeholder="e.g., Analyse the causation and provide a summary of findings."
              className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-orchard-text-muted mb-1">
              Task Prompt <span className="text-red-500">*</span>
              <span className="font-normal text-orchard-sage ml-1">
                (section-specific instructions composed into the system prompt)
              </span>
            </label>
            <textarea
              value={taskPrompt}
              onChange={(e) => setTaskPrompt(e.target.value)}
              rows={10}
              placeholder="Enter the task-specific instructions..."
              className="w-full rounded-lg border border-orchard bg-white px-3 py-2 text-sm font-mono focus:border-orchard-sage focus:outline-none focus:ring-1 focus:ring-orchard-sage resize-y"
            />
            <p className="mt-1 text-xs text-orchard-text-muted">
              {taskPrompt.length.toLocaleString()} characters
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-orchard px-4 py-2 text-sm font-medium text-orchard-bark hover:bg-orchard-cream transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isValid || isCreating}
              className={cn(
                'flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors',
                isValid
                  ? 'bg-orchard-forest text-white hover:bg-orchard-forest/90'
                  : 'bg-orchard-cream text-orchard-text-muted cursor-not-allowed'
              )}
            >
              {isCreating ? (
                <>
                  <Loader className="h-4 w-4 animate-spin" />
                  <span>Creating...</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>Create Task</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function TasksPage() {
  const [tasks, setTasks] = useState<TaskDefinition[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [expandedTask, setExpandedTask] = useState<string | null>(null)
  const [showCreateForm, setShowCreateForm] = useState(false)

  useEffect(() => {
    const loadTasks = async () => {
      setIsLoading(true)
      setError(null)
      try {
        const taskList = await taskDefinitionsAPI.list('sheldon')
        setTasks(taskList)
        if (taskList.length > 0) {
          setExpandedTask(taskList[0].code)
        }
      } catch (err) {
        setError('Failed to load task definitions')
        console.error(err)
      } finally {
        setIsLoading(false)
      }
    }
    loadTasks()
  }, [])

  const handleSave = useCallback(async (code: string, updates: Partial<TaskDefinition>) => {
    try {
      const updated = await taskDefinitionsAPI.update(code, updates)
      setTasks((prev) =>
        prev.map((t) => (t.code === code ? updated : t))
          .sort((a, b) => a.displayName.localeCompare(b.displayName))
      )
    } catch (err) {
      console.error('Failed to save task:', err)
      throw err
    }
  }, [])

  const handleCreate = useCallback((newTask: TaskDefinition) => {
    setTasks((prev) =>
      [...prev, newTask].sort((a, b) => a.displayName.localeCompare(b.displayName))
    )
    setExpandedTask(newTask.code)
  }, [])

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
                <h1 className="heading-serif text-lg leading-tight">Task Management</h1>
                <p className="text-xs text-orchard-text-muted">
                  Configure task prompts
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

      <main className="flex-1 overflow-auto p-6">
        <div className="mx-auto max-w-3xl">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <h2 className="heading-serif text-2xl mb-2">Task Prompts</h2>
              <p className="text-orchard-text-muted">
                Each task has a <strong>User-Visible Prompt</strong> (shown in the chat window)
                and a <strong>Task Prompt</strong> (section-specific instructions composed into
                the system prompt alongside the shared Sheldon layers).
              </p>
            </div>
            <button
              onClick={() => setShowCreateForm(true)}
              className="flex items-center gap-2 rounded-lg bg-orchard-forest px-4 py-2 text-sm font-medium text-white hover:bg-orchard-forest/90 transition-colors flex-shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>New Task</span>
            </button>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader className="h-6 w-6 animate-spin text-orchard-sage" />
            </div>
          ) : error ? (
            <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          ) : tasks.length === 0 ? (
            <div className="rounded-lg bg-orchard-cream px-4 py-8 text-center text-orchard-text-muted">
              No task definitions found. Run the database migrations to create default tasks.
            </div>
          ) : (
            <div className="space-y-3">
              {tasks.map((task) => (
                <TaskEditor
                  key={task.code}
                  task={task}
                  isExpanded={expandedTask === task.code}
                  onToggle={() =>
                    setExpandedTask((prev) => (prev === task.code ? null : task.code))
                  }
                  onSave={handleSave}
                />
              ))}
            </div>
          )}
        </div>
      </main>

      {showCreateForm && (
        <CreateTaskForm
          onClose={() => setShowCreateForm(false)}
          onCreate={handleCreate}
        />
      )}
    </div>
  )
}
