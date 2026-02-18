import fs from 'fs';
import path from 'path';

import pool from '../../../config/database.js';
import { fetchPageRasters } from '../../../services/documents/page-rasters.js';
import {
  getChunkContainingPage,
  getDocumentChunksAndImages,
  getDocumentDetails,
  getDocumentForSubDocuments,
  getDocumentStorageRootById,
  listDocumentsByMatter,
  listRagAssets,
  listSubDocuments,
} from '../../../services/documents/repository.js';
import { getDocumentStorageRoot } from '../../../services/documents/storage-cleanup.js';

const fsp = fs.promises;

export async function listDocuments(req, res, next) {
  try {
    const { matterId, status } = req.query;

    if (!matterId) {
      return res.status(400).json({ error: 'matterId query parameter is required' });
    }

    const rows = await listDocumentsByMatter(pool, { matterId, status });
    res.json(rows);
  } catch (error) {
    next(error);
  }
}

export async function getDocument(req, res, next) {
  try {
    const { documentId } = req.params;
    const document = await getDocumentDetails(pool, documentId);
    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }
    res.json(document);
  } catch (error) {
    next(error);
  }
}

export async function listDocumentAssets(req, res, next) {
  try {
    const { documentId } = req.params;
    const assets = await listRagAssets(pool, documentId);
    res.json({ assets });
  } catch (error) {
    next(error);
  }
}

export async function getDocumentChunks(req, res, next) {
  try {
    const { documentId } = req.params;
    const { chunks, images } = await getDocumentChunksAndImages(pool, documentId);
    res.json({ chunks, images });
  } catch (error) {
    next(error);
  }
}

export async function getDocumentSpansForPage(req, res, next) {
  try {
    const { documentId, pageNumber } = req.params;
    const page = parseInt(pageNumber, 10);

    if (Number.isNaN(page) || page < 1) {
      return res.status(400).json({ error: 'Invalid page number' });
    }

    const { exists, storageRoot } = await getDocumentStorageRootById(pool, documentId);
    if (!exists) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const documentRoot = getDocumentStorageRoot(storageRoot);
    if (!documentRoot) {
      return res.status(404).json({ error: 'Document storage not configured' });
    }

    const padded = String(page).padStart(4, '0');
    const spansPath = path.join(documentRoot, 'rag', 'context-spans', `page-${padded}.json`);

    try {
      const spansContent = await fsp.readFile(spansPath, 'utf8');
      const spansData = JSON.parse(spansContent);
      res.json(spansData);
    } catch {
      res.json({ page, spans: [] });
    }
  } catch (error) {
    next(error);
  }
}

export async function getDocumentPageText(req, res, next) {
  try {
    const { documentId, pageNumber } = req.params;
    const page = parseInt(pageNumber, 10);

    if (Number.isNaN(page) || page < 1) {
      return res.status(400).json({ error: 'Invalid page number' });
    }

    const chunk = await getChunkContainingPage(pool, { documentId, page });
    if (!chunk) {
      return res.status(404).json({
        error: 'Page not found',
        document_id: documentId,
        page_number: page,
      });
    }

    res.json({
      page,
      text: chunk.text || '',
      markdown: null,
    });
  } catch (error) {
    next(error);
  }
}

export async function getDocumentSubDocuments(req, res, next) {
  try {
    const { documentId } = req.params;
    const document = await getDocumentForSubDocuments(pool, documentId);
    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }
    const subDocuments = await listSubDocuments(pool, documentId);

    res.json({
      documentId,
      filename: document.original_filename,
      subDocuments,
      count: subDocuments.length,
    });
  } catch (error) {
    next(error);
  }
}

export async function getPageRasters(req, res, next) {
  try {
    const { pages } = req.body;

    if (!Array.isArray(pages) || pages.length === 0) {
      return res.status(400).json({ error: 'pages array is required' });
    }

    if (pages.length > 50) {
      return res.status(400).json({ error: 'Maximum 50 pages per request' });
    }

    const results = await fetchPageRasters(pool, pages);
    res.json({ pages: results });
  } catch (error) {
    next(error);
  }
}
