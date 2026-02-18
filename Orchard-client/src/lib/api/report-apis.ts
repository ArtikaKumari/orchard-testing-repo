import { api } from './core'
import type { Fact, FieldConflictResolution, FieldVersion, Prompt, RAGorchConfig, RAGorchSettings, Report, ReportFieldValue, ReportSection, ReportTemplate, RetrievedPage, TemplateFieldDefinition } from './types'

export const promptsApi = {
  getPrompts: async (service?: string): Promise<Prompt[]> => {
    const params = service ? `?service=${service}` : ''
    const response = await api.get(`/prompts${params}`)
    return response.data.prompts
  },
  getPrompt: async (service: string, name: string): Promise<Prompt> => {
    const response = await api.get(`/prompts/${service}/${name}`)
    return response.data.prompt
  },
  updatePrompt: async (service: string, name: string, content: string, description?: string): Promise<Prompt> => {
    const response = await api.put(`/prompts/${service}/${name}`, { content, description })
    return response.data.prompt
  },
}

export const reportsAPI = {
  listTemplates: async (): Promise<ReportTemplate[]> => {
    const response = await api.get('/reports/templates')
    return response.data.templates
  },
  getTemplate: async (code: string): Promise<ReportTemplate> => {
    const response = await api.get(`/reports/templates/${code}`)
    return response.data
  },
  listByMatter: async (matterId: string): Promise<Report[]> => {
    const response = await api.get(`/reports/matter/${matterId}`)
    return response.data.reports
  },
  get: async (reportId: string): Promise<Report> => {
    const response = await api.get(`/reports/${reportId}`)
    return response.data
  },
  create: async (data: {
    matterId: string
    title: string
    templateCode?: string
  }): Promise<Report> => {
    const response = await api.post('/reports', data)
    return response.data
  },
  update: async (
    reportId: string,
    updates: { title?: string; status?: Report['status']; templateCode?: string }
  ): Promise<Report> => {
    const response = await api.patch(`/reports/${reportId}`, updates)
    return response.data
  },
  delete: async (reportId: string): Promise<void> => {
    await api.delete(`/reports/${reportId}`)
  },
  listSections: async (reportId: string): Promise<ReportSection[]> => {
    const response = await api.get(`/reports/${reportId}/sections`)
    return response.data.sections
  },
  getSection: async (reportId: string, sectionId: string): Promise<ReportSection> => {
    const response = await api.get(`/reports/${reportId}/sections/${sectionId}`)
    return response.data
  },
  createSection: async (
    reportId: string,
    data: { code: string; displayName: string; displayOrder?: number }
  ): Promise<ReportSection> => {
    const response = await api.post(`/reports/${reportId}/sections`, data)
    return response.data
  },
  updateSection: async (
    reportId: string,
    sectionId: string,
    updates: { displayName?: string; displayOrder?: number; prose?: string; proseGeneratedAt?: string; metadata?: Record<string, unknown> }
  ): Promise<ReportSection> => {
    const response = await api.patch(`/reports/${reportId}/sections/${sectionId}`, updates)
    return response.data
  },
  deleteSection: async (reportId: string, sectionId: string): Promise<void> => {
    await api.delete(`/reports/${reportId}/sections/${sectionId}`)
  },
  assignFactsToSection: async (
    sectionId: string,
    factIds: string[]
  ): Promise<{ assignments: { factId: string; sectionId: string; assignedAt: string }[] }> => {
    const response = await api.post(`/reports/sections/${sectionId}/facts`, { factIds })
    return response.data
  },
  unassignFactFromSection: async (sectionId: string, factId: string): Promise<void> => {
    await api.delete(`/reports/sections/${sectionId}/facts/${factId}`)
  },
  generateProse: async (reportId: string, sectionId: string): Promise<{ prose: string; factCount: number }> => {
    const response = await api.post(`/reports/${reportId}/sections/${sectionId}/generate-prose`)
    return response.data
  },
  createTemplate: async (data: {
    code: string
    displayName: string
    description?: string
    defaultSections?: ReportTemplate['defaultSections']
  }): Promise<ReportTemplate> => {
    const response = await api.post('/reports/templates', data)
    return response.data
  },
  updateTemplate: async (
    code: string,
    updates: { displayName?: string; description?: string; defaultSections?: ReportTemplate['defaultSections'] }
  ): Promise<ReportTemplate> => {
    const response = await api.patch(`/reports/templates/${code}`, updates)
    return response.data
  },
  deleteTemplate: async (code: string): Promise<void> => {
    await api.delete(`/reports/templates/${code}`)
  },
  cloneTemplate: async (
    code: string,
    data: { newCode: string; newDisplayName: string }
  ): Promise<ReportTemplate> => {
    const response = await api.post(`/reports/templates/${code}/clone`, data)
    return response.data
  },
}

// =============================================================================
// Template Fields API
// =============================================================================

export const templateFieldsAPI = {
  list: async (templateCode: string): Promise<TemplateFieldDefinition[]> => {
    const response = await api.get(`/template-fields/${templateCode}`)
    return response.data.fields
  },
  create: async (data: {
    templateCode: string
    fieldCode: string
    fieldType: TemplateFieldDefinition['fieldType']
    displayName: string
    displayOrder?: number
    groupName?: string
    allowedValues?: string[]
    placeholder?: string
    required?: boolean
  }): Promise<TemplateFieldDefinition> => {
    const response = await api.post('/template-fields', data)
    return response.data
  },
  update: async (fieldId: string, updates: Partial<Pick<TemplateFieldDefinition, 'displayName' | 'displayOrder' | 'groupName' | 'allowedValues' | 'placeholder' | 'required'>>): Promise<TemplateFieldDefinition> => {
    const response = await api.patch(`/template-fields/${fieldId}`, updates)
    return response.data
  },
  remove: async (fieldId: string): Promise<void> => {
    await api.delete(`/template-fields/${fieldId}`)
  },
}

// =============================================================================
// Report Fields API
// =============================================================================

export const reportFieldsAPI = {
  list: async (reportId: string): Promise<ReportFieldValue[]> => {
    const response = await api.get(`/report-fields/${reportId}`)
    return response.data.fields
  },
  update: async (reportId: string, fieldCode: string, value: string | null, source?: string): Promise<ReportFieldValue> => {
    const response = await api.patch(`/report-fields/${reportId}/${fieldCode}`, { value, source })
    return response.data
  },
  bulkUpdate: async (reportId: string, fields: Record<string, string | null>): Promise<{ updated: { fieldCode: string; value: string | null }[] }> => {
    const response = await api.patch(`/report-fields/${reportId}`, { fields })
    return response.data
  },
  resolveConflicts: async (reportId: string, resolutions: FieldConflictResolution[]): Promise<{ resolved: number }> => {
    const response = await api.post(`/report-fields/${reportId}/resolve-conflicts`, { resolutions })
    return response.data
  },
  getVersions: async (reportId: string, fieldCode: string): Promise<FieldVersion[]> => {
    const response = await api.get(`/report-fields/${reportId}/${fieldCode}/versions`)
    return response.data.versions
  },
  restoreVersion: async (reportId: string, fieldCode: string, versionId: string): Promise<ReportFieldValue> => {
    const response = await api.post(`/report-fields/${reportId}/${fieldCode}/restore`, { versionId })
    return response.data
  },
}

export const factsAPI = {
  list: async (threadId: string): Promise<Fact[]> => {
    const response = await api.get(`/facts/${threadId}`)
    return response.data.facts
  },
  listByThread: async (threadId: string): Promise<Fact[]> => {
    const response = await api.get(`/facts/thread/${threadId}`)
    return response.data.facts
  },
  listByMatter: async (matterId: string): Promise<Fact[]> => {
    const response = await api.get(`/facts/matter/${matterId}`)
    return response.data.facts
  },
  create: async (fact: {
    messageId: string
    threadId: string
    matterId?: string
    sentenceId: string
    originalText: string
    citations?: Fact['citations']
    retrievedPages?: RetrievedPage[]
  }): Promise<Fact> => {
    const response = await api.post('/facts', fact)
    return response.data
  },
  update: async (
    factId: string,
    updates: { editedText?: string; status?: Fact['status']; citations?: Fact['citations'] }
  ): Promise<Fact> => {
    const response = await api.patch(`/facts/${factId}`, updates)
    return response.data
  },
  assignToSections: async (factId: string, sectionIds: string[]): Promise<Fact> => {
    const response = await api.post(`/facts/${factId}/sections`, { sectionIds })
    return response.data
  },
  remove: async (factId: string): Promise<void> => {
    await api.delete(`/facts/${factId}`)
  },
}

export const ragOrchAPI = {
  getConfig: async (): Promise<RAGorchConfig> => {
    const response = await api.get('/admin/ragorch')
    return response.data
  },
  updateSettings: async (settings: Partial<RAGorchSettings>): Promise<{ settings: RAGorchSettings }> => {
    const response = await api.patch('/admin/ragorch', settings)
    return response.data
  },
  updatePrompt: async (name: string, content: string, description?: string): Promise<Prompt> => {
    return promptsApi.updatePrompt('ragorch', name, content, description)
  },
  refreshPrompts: async (): Promise<void> => {
    console.log('Prompt refresh requires RAGorch service restart')
  },
}
