// routes/documents.js
// Document-centric APIs (detail, downloads, task execution)

import express from 'express';
import {
  getDocument,
  getDocumentChunks,
  getDocumentPageText,
  getDocumentSpansForPage,
  getDocumentSubDocuments,
  getPageRasters,
  listDocumentAssets,
  listDocuments,
} from './documents/handlers/read-handlers.js';
import { downloadDocumentAsset, getDocumentFile } from './documents/handlers/file-handlers.js';
import {
  createDocumentTaskRun,
  getDocumentTaskRun,
  listDocumentTaskRuns,
} from './documents/handlers/task-handlers.js';
import { deleteDocument, reprocessDocument } from './documents/handlers/lifecycle-handlers.js';
import { shouldExtractLOI, extractLOI } from '../services/loi/extraction.js';

const router = express.Router();

// GET /api/documents - List documents with optional filters
// Used by Orchard Agent to get corpus index
router.get('/', listDocuments);

router.get('/:documentId', getDocument);
router.get('/:documentId/file', getDocumentFile);

router.get('/:documentId/assets', listDocumentAssets);
router.get('/:documentId/assets/:assetId/download', downloadDocumentAsset);

router.get('/:documentId/chunks', getDocumentChunks);

// GET /api/documents/:documentId/spans/:pageNumber - Get spans for a specific page
// Returns span data with bounding boxes for highlighting
router.get('/:documentId/spans/:pageNumber', getDocumentSpansForPage);

// GET /api/documents/:documentId/pages/:pageNumber - Get full text for a specific page
// Returns text content from the chunk for that page
router.get('/:documentId/pages/:pageNumber', getDocumentPageText);

router.get('/:documentId/tasks', listDocumentTaskRuns);
router.get('/:documentId/tasks/:taskRunId', getDocumentTaskRun);
router.post('/:documentId/tasks', createDocumentTaskRun);

// POST /api/documents/:documentId/reprocess - Resubmit document to RAGorch
router.post('/:documentId/reprocess', reprocessDocument);

router.delete('/:documentId', deleteDocument);

// GET /api/documents/:documentId/sub-documents - Get sub-documents for a bundle
router.get('/:documentId/sub-documents', getDocumentSubDocuments);

// POST /api/documents/page-rasters - Fetch raster images for specific pages
// Used by fact extraction pipeline
router.post('/page-rasters', getPageRasters);

// POST /api/documents/:documentId/extract-loi - Manual LOI extraction trigger
router.post('/:documentId/extract-loi', async (req, res, next) => {
  try {
    const { documentId } = req.params;

    const check = await shouldExtractLOI(documentId);
    if (!check.shouldExtract) {
      const messages = {
        document_not_found: 'Document not found',
        not_loi_category: 'Document is not categorised as an LOI',
        not_processed: 'Document has not finished processing yet',
        exceeds_page_limit: `Document has ${check.pageCount} pages — LOI extraction is limited to 20 pages. Check that this document is correctly categorised as an LOI.`,
      };
      return res.status(400).json({
        error: messages[check.reason] || `Cannot extract: ${check.reason}`,
        reason: check.reason,
      });
    }

    const result = await extractLOI(documentId);
    res.json({
      message: 'LOI extraction complete',
      reportId: result.reportId,
      extraction: result.extraction,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
