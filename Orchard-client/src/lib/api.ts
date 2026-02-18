/**
 * Compatibility export surface for Orchard backend and Orchard Agent APIs.
 */

export * from './api/types'

export { organisationsAPI, mattersAPI, documentsAPI, spansAPI, categoriesAPI, queryAPI } from './api/resource-apis'
export { taskDefinitionsAPI, chatAPI, factQueriesAPI, agentAPI } from './api/workflow-apis'
export { promptsApi, reportsAPI, factsAPI, ragOrchAPI, templateFieldsAPI, reportFieldsAPI } from './api/report-apis'

export { default } from './api/core'
