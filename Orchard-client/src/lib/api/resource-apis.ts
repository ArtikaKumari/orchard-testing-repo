import { BASE_URL, api } from './core'
import type {
  CreateMatterPayload,
  CreateOrganisationPayload,
  Document,
  DocumentCategory,
  DocumentSpan,
  Matter,
  Organisation,
  RagAsset,
  SearchResult,
  SpanLookupResult,
  SubDocument,
  UploadDocumentsPayload,
} from './types'

export const organisationsAPI = {
  list: async (): Promise<Organisation[]> => {
    const response = await api.get('/organisations')
    return response.data.organisations
  },
  create: async (payload: CreateOrganisationPayload): Promise<Organisation> => {
    const response = await api.post('/organisations', payload)
    return response.data
  },
}

export const mattersAPI = {
  list: async (organisationId: string): Promise<Matter[]> => {
    const response = await api.get(`/organisations/${organisationId}/matters`)
    return response.data.matters || []
  },
  getWithDocuments: async (organisationId: string, matterId: string) => {
    const response = await api.get(`/organisations/${organisationId}/matters/${matterId}`)
    return response.data
  },
  create: async (organisationId: string, payload: CreateMatterPayload): Promise<Matter> => {
    const response = await api.post(`/organisations/${organisationId}/matters`, payload)
    return response.data
  },
  setCanonicalLOI: async (organisationId: string, matterId: string, documentId: string): Promise<{ message: string; canonicalLoiDocumentId: string }> => {
    const response = await api.patch(`/organisations/${organisationId}/matters/${matterId}/canonical-loi`, { documentId })
    return response.data
  },
}

export const documentsAPI = {
  get: async (documentId: string) => {
    const response = await api.get(`/documents/${documentId}`)
    return response.data
  },
  getPdfUrl: (documentId: string) => `${BASE_URL}/documents/${documentId}/file`,
  getChunks: async (documentId: string) => {
    const response = await api.get(`/documents/${documentId}/chunks`)
    return response.data
  },
  getSpans: async (documentId: string, pageNumber: number): Promise<DocumentSpan[]> => {
    try {
      const response = await api.get(`/documents/${documentId}/spans/${pageNumber}`)
      return response.data.spans || []
    } catch {
      return []
    }
  },
  getAssets: async (documentId: string): Promise<RagAsset[]> => {
    const response = await api.get(`/documents/${documentId}/assets`)
    return response.data.assets || []
  },
  getAssetDownloadUrl: (documentId: string, assetId: string) =>
    `${BASE_URL}/documents/${documentId}/assets/${assetId}/download`,
  upload: async (
    organisationId: string,
    matterId: string,
    payload: UploadDocumentsPayload
  ): Promise<{ message: string; documents: Document[] }> => {
    const formData = new FormData()
    payload.files.forEach((file) => {
      formData.append('files', file)
    })
    formData.append('categoryCode', payload.categoryCode)
    if (payload.title) {
      formData.append('title', payload.title)
    }

    const response = await api.post(
      `/organisations/${organisationId}/matters/${matterId}/documents`,
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        timeout: 300000,
      }
    )
    return response.data
  },
  list: async (matterId: string): Promise<Document[]> => {
    const response = await api.get('/documents', { params: { matterId } })
    return response.data
  },
  delete: async (documentId: string): Promise<{ message: string; documentId: string; cleanup: object }> => {
    const response = await api.delete(`/documents/${documentId}`)
    return response.data
  },
  getSubDocuments: async (documentId: string): Promise<{ subDocuments: SubDocument[]; count: number }> => {
    try {
      const response = await api.get(`/documents/${documentId}/sub-documents`)
      return response.data
    } catch {
      return { subDocuments: [], count: 0 }
    }
  },
  extractLOI: async (documentId: string): Promise<{ message: string; reportId: string; extraction: any }> => {
    const response = await api.post(`/documents/${documentId}/extract-loi`)
    return response.data
  },
}

export const spansAPI = {
  lookup: async (spanIds: string[]): Promise<SpanLookupResult[]> => {
    const response = await api.post('/spans/lookup', { spanIds })
    return response.data.spans || []
  },
}

const DEFAULT_CATEGORIES: DocumentCategory[] = [
  { id: '1', code: 'LOI', displayName: 'Letter of Instruction', description: 'Documents instructing an expert' },
  { id: '2', code: 'BRIEF', displayName: 'Brief', description: 'Legal briefs and summaries' },
  { id: '3', code: 'OTHER', displayName: 'Other', description: 'Other document types' },
]

export const categoriesAPI = {
  list: async (): Promise<DocumentCategory[]> => {
    try {
      const response = await api.get('/document-categories')
      const categories = response.data.categories
      return categories?.length > 0 ? categories : DEFAULT_CATEGORIES
    } catch {
      return DEFAULT_CATEGORIES
    }
  },
}

export const queryAPI = {
  search: async (
    query: string,
    documentId?: string,
    topK = 5
  ): Promise<SearchResult> => {
    const response = await api.post('/query/search', {
      query,
      documentId,
      topK,
      includeImages: true,
    })
    return response.data
  },
}
