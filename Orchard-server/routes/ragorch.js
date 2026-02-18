// routes/ragorch.js
// Webhook surface for RAGorch callbacks (processing progress + completion)

import express from 'express';
import pool from '../config/database.js';
import {
  ingestRagorchResult,
  markRagorchFailure
} from '../services/processor/orchestrator.js';
import { shouldExtractLOI, extractLOI } from '../services/loi/extraction.js';

const router = express.Router();

router.post('/callback', async (req, res, next) => {
  try {
    const { job_id: jobId, stage, progress, message, data } = req.body || {};
    const documentId = data?.document_id || req.query.documentId;

    if (!documentId) {
      return res.status(400).json({ error: 'Missing document_id in callback payload' });
    }

    if (stage === 'complete') {
      await ingestRagorchResult(documentId, jobId);

      // Auto-trigger LOI extraction (fire-and-forget)
      const loiCheck = await shouldExtractLOI(documentId);
      if (loiCheck.shouldExtract) {
        extractLOI(documentId).catch(err => {
          console.error(`[LOI] Auto-extraction failed for document ${documentId}:`, err.message);
        });
      } else if (loiCheck.reason === 'exceeds_page_limit') {
        console.log(
          `[LOI] Document ${documentId} has ${loiCheck.pageCount} pages — skipping extraction`
        );
      }

      return res.json({ ok: true });
    }

    if (stage === 'error') {
      await markRagorchFailure(documentId, jobId, message || 'RAGorch reported error');
      return res.json({ ok: true });
    }

    const ragorchMeta = {
      jobId,
      stage,
      progress,
      message,
      lastUpdate: new Date().toISOString(),
      ...data,
    };

    const metadataPatch = {
      ragorch: ragorchMeta,
    };

    let statusUpdate = null;
    if (stage === 'complete') {
      statusUpdate = 'ragorch-complete';
    } else if (stage === 'error') {
      statusUpdate = 'ragorch-failed';
    } else if (stage) {
      statusUpdate = 'ragorch-processing';
    }

    await pool.query(
      `UPDATE documents
         SET metadata = COALESCE(metadata, '{}'::jsonb) || $1::jsonb,
             updated_at = NOW()
       WHERE id = $2`,
      [JSON.stringify(metadataPatch), documentId]
    );

    if (statusUpdate) {
      await pool.query(
        `UPDATE documents
            SET status = $1,
                updated_at = NOW()
          WHERE id = $2`,
        [statusUpdate, documentId]
      );
    }

    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

export default router;

