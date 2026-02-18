'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { useOrchard } from '@/context/OrchardContext'
import { reportsAPI, reportFieldsAPI, Report, ReportFieldValue, ReportTemplate } from '@/lib/api'
import { ReportFactsSidebar } from './ReportFactsSidebar'
import { ReportContent } from './ReportContent'
import { Loader, FileText, AlertTriangle } from '@/components/ui/Icons'

export function ReportView() {
  const { selectedMatter } = useOrchard()
  const [report, setReport] = useState<Report | null>(null)
  const [fields, setFields] = useState<ReportFieldValue[]>([])
  const [templates, setTemplates] = useState<ReportTemplate[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [factsSidebarExpanded, setFactsSidebarExpanded] = useState(true)
  const [showTemplateModal, setShowTemplateModal] = useState(false)

  // Load report, fields, and templates
  useEffect(() => {
    if (!selectedMatter) {
      setReport(null)
      setFields([])
      setIsLoading(false)
      return
    }

    const loadReport = async () => {
      setIsLoading(true)
      setError(null)
      try {
        // Load templates list and report in parallel
        const [templateList, reports] = await Promise.all([
          reportsAPI.listTemplates(),
          reportsAPI.listByMatter(selectedMatter.id),
        ])
        setTemplates(templateList)

        if (reports.length > 0) {
          const fullReport = await reportsAPI.get(reports[0].id)
          setReport(fullReport)

          // Load field values
          const fieldValues = await reportFieldsAPI.list(fullReport.id)
          setFields(fieldValues)
        } else {
          setReport(null)
          setFields([])
        }
      } catch (err) {
        console.error('[ReportView] Failed to load report:', err)
        setError('Failed to load report')
      } finally {
        setIsLoading(false)
      }
    }

    loadReport()
  }, [selectedMatter])

  // Reload report (sections, metadata)
  const reloadReport = useCallback(async () => {
    if (!report) return
    try {
      const updated = await reportsAPI.get(report.id)
      setReport(updated)
    } catch (err) {
      console.error('[ReportView] Failed to reload report:', err)
    }
  }, [report])

  // Reload fields
  const reloadFields = useCallback(async () => {
    if (!report) return
    try {
      const fieldValues = await reportFieldsAPI.list(report.id)
      setFields(fieldValues)
    } catch (err) {
      console.error('[ReportView] Failed to reload fields:', err)
    }
  }, [report])

  // Field saved handler — update local state optimistically
  const handleFieldSaved = useCallback((fieldCode: string, updated: ReportFieldValue) => {
    setFields(prev => prev.map(f => f.fieldCode === fieldCode ? { ...f, ...updated } : f))
  }, [])

  // Save questions (stored in question_list field as JSON array)
  const handleSaveQuestions = useCallback(async (questions: string[]) => {
    if (!report) return
    await reportFieldsAPI.update(report.id, 'questions', JSON.stringify(questions))
    await reloadFields()
  }, [report, reloadFields])

  // Update section prose
  const handleUpdateProse = useCallback(async (sectionId: string, prose: string) => {
    if (!report) return
    await reportsAPI.updateSection(report.id, sectionId, { prose })
    await reloadReport()
  }, [report, reloadReport])

  // Generate prose for a section
  const handleGenerateProse = useCallback(async (sectionId: string) => {
    if (!report) return
    await reportsAPI.generateProse(report.id, sectionId)
    await reloadReport()
  }, [report, reloadReport])

  // Switch template
  const handleTemplateChange = useCallback(async (templateCode: string) => {
    if (!report || templateCode === report.templateCode) return
    try {
      await reportsAPI.update(report.id, { templateCode })
      // Reload everything — fields may change with new template
      const updated = await reportsAPI.get(report.id)
      setReport(updated)
      const fieldValues = await reportFieldsAPI.list(report.id)
      setFields(fieldValues)
    } catch (err) {
      console.error('[ReportView] Failed to switch template:', err)
    }
  }, [report])

  // Parse questions from the question_list field
  const questions: string[] = useMemo(() => {
    const questionField = fields.find(f => f.fieldType === 'question_list')
    if (!questionField?.value) return []
    try {
      return JSON.parse(questionField.value)
    } catch {
      return []
    }
  }, [fields])

  // Loading state
  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center bg-gradient-orchard">
        <div className="text-center">
          <Loader className="mx-auto h-8 w-8 text-orchard-forest animate-spin mb-4" />
          <p className="text-orchard-text-muted">Loading report...</p>
        </div>
      </div>
    )
  }

  // Error state
  if (error) {
    return (
      <div className="flex h-full items-center justify-center bg-gradient-orchard">
        <div className="text-center">
          <p className="text-red-600 mb-2">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="text-sm text-orchard-forest hover:underline"
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  // No report state
  if (!report) {
    return (
      <div className="flex h-full items-center justify-center bg-gradient-orchard">
        <div className="text-center">
          <FileText className="mx-auto h-16 w-16 text-orchard-sage mb-4" />
          <h2 className="heading-serif text-xl text-orchard-bark mb-2">No Report</h2>
          <p className="text-orchard-text-muted">
            No report found for this matter.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header bar with template selector */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-orchard bg-orchard-parchment flex-shrink-0">
        <div className="flex items-center gap-3">
          <h2 className="text-sm font-semibold text-orchard-bark">{report.title}</h2>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-orchard-moss/20 text-orchard-forest">{report.status}</span>
        </div>

        {/* Template chip + change button */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-orchard-text-muted">Template:</span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orchard-moss/15 px-3 py-1 text-xs font-medium text-orchard-forest">
            {templates.find(t => t.code === report.templateCode)?.displayName || report.templateCode}
          </span>
          <button
            onClick={() => setShowTemplateModal(true)}
            className="text-[10px] text-orchard-text-muted hover:text-orchard-forest underline"
          >
            Change
          </button>
        </div>
      </div>

      {/* Main content area: sidebar + editor */}
      <div className="flex flex-1 overflow-hidden">
        {/* Facts sidebar */}
        <ReportFactsSidebar
          matterId={selectedMatter!.id}
          isExpanded={factsSidebarExpanded}
          onToggle={() => setFactsSidebarExpanded(!factsSidebarExpanded)}
        />

        {/* Main content */}
        <ReportContent
          reportId={report.id}
          fields={fields}
          sections={report.sections || []}
          questions={questions}
          onFieldSaved={handleFieldSaved}
          onUpdateProse={handleUpdateProse}
          onGenerateProse={handleGenerateProse}
          onSaveQuestions={handleSaveQuestions}
        />
      </div>

      {/* Template change confirmation modal */}
      {showTemplateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-500" />
              <div>
                <h3 className="text-sm font-semibold text-orchard-bark">Change Report Template</h3>
                <p className="mt-1 text-xs text-orchard-text-muted">
                  Some fields from your current template may not be visible in the new template.
                  Their values are preserved — you can switch back at any time.
                </p>
              </div>
            </div>

            <div className="mb-4 space-y-1.5">
              {templates.map(t => (
                <button
                  key={t.code}
                  disabled={t.code === report.templateCode}
                  onClick={async () => {
                    await handleTemplateChange(t.code)
                    setShowTemplateModal(false)
                  }}
                  className={`w-full rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                    t.code === report.templateCode
                      ? 'border-orchard-sage bg-orchard-moss/10 text-orchard-forest font-medium cursor-default'
                      : 'border-orchard bg-white text-orchard-bark hover:border-orchard-sage hover:bg-orchard-moss/5'
                  }`}
                >
                  <span>{t.displayName}</span>
                  {t.code === report.templateCode && (
                    <span className="ml-2 text-[10px] text-orchard-sage">(current)</span>
                  )}
                </button>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => setShowTemplateModal(false)}
                className="rounded-lg px-4 py-1.5 text-xs text-orchard-text-muted hover:text-orchard-bark"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
