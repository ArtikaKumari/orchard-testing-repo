import fs from 'fs';
import path from 'path';

import pool from '../../../config/database.js';
import { processDocument } from '../../../services/processor/orchestrator.js';
import {
  cleanupDocumentStorage,
  getDocumentStorageRoot,
} from '../../../services/documents/storage-cleanup.js';
import {
  clearDocumentDerivedData,
  deleteDocumentRecord,
  getDocumentForDeletion,
  listDocumentRagAssetPaths,
  listDocumentTaskOutputPaths,
  resetDocumentToUploaded,
} from '../../../services/documents/lifecycle.js';
import { getDocumentForReprocess } from '../../../services/documents/repository.js';

export async function reprocessDocument(req, res, next) {
  try {
    const { documentId } = req.params;
    const document = await getDocumentForReprocess(pool, documentId);
    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const documentDir = getDocumentStorageRoot(document.storageRoot);
    if (!documentDir) {
      return res.status(400).json({ error: 'Document storage not configured' });
    }

    const sourcePath = path.join(documentDir, 'source', document.originalFilename);
    if (!fs.existsSync(sourcePath)) {
      return res.status(400).json({ error: 'Source PDF not found on disk' });
    }

    await clearDocumentDerivedData(pool, documentId);
    await resetDocumentToUploaded(pool, documentId);

    const jobId = await processDocument(documentId, sourcePath);

    res.json({
      message: 'Document resubmitted for processing',
      documentId,
      jobId,
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteDocument(req, res, next) {
  const client = await pool.connect();
  try {
    const { documentId } = req.params;

    await client.query('BEGIN');

    const document = await getDocumentForDeletion(client, documentId);
    if (!document) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Document not found' });
    }

    const ragAssetPaths = await listDocumentRagAssetPaths(client, documentId);
    const taskOutputPaths = await listDocumentTaskOutputPaths(client, documentId);
    await deleteDocumentRecord(client, documentId);
    await client.query('COMMIT');

    const cleanupSummary = await cleanupDocumentStorage({
      storageRoot: document.storageRoot,
      ragAssetPaths,
      taskOutputPaths,
    });

    if (
      cleanupSummary.storageRootError ||
      cleanupSummary.ragAssetErrors.length > 0 ||
      cleanupSummary.taskOutputErrors.length > 0
    ) {
      console.warn(
        `Completed document ${documentId} deletion with filesystem warnings`,
        cleanupSummary
      );
    }

    res.json({
      message: 'Document deleted successfully',
      documentId,
      cleanup: cleanupSummary,
    });
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Failed to roll back document deletion transaction', rollbackError);
    }
    next(error);
  } finally {
    client.release();
  }
}
