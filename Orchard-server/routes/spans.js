// routes/spans.js
// Span lookup and page asset endpoints

import express from 'express';
import pool from '../config/database.js';
import { loadImageAsBase64 } from '../services/storage/index.js';

const router = express.Router();

router.post('/lookup', async (req, res, next) => {
  try {
    const { spanIds } = req.body || {};
    if (!Array.isArray(spanIds) || spanIds.length === 0) {
      return res.status(400).json({ error: 'spanIds array is required' });
    }

    const trimmed = spanIds.filter((id) => typeof id === 'string' && id.trim());
    if (trimmed.length === 0) {
      return res.status(400).json({ error: 'spanIds must be non-empty strings' });
    }

    const result = await pool.query(
      `SELECT span_id AS "spanId",
              document_id AS "documentId",
              page_index AS "pageIndex",
              text,
              bbox,
              origin,
              confidence,
              page_only AS "pageOnly"
         FROM spans
        WHERE span_id = ANY($1::text[])`,
      [trimmed]
    );

    const spans = result.rows.map((row) => ({
      ...row,
      page: row.pageIndex + 1,
    }));

    res.json({ spans });
  } catch (error) {
    next(error);
  }
});

router.post('/pages', async (req, res, next) => {
  try {
    const { pages } = req.body || {};
    if (!Array.isArray(pages) || pages.length === 0) {
      return res.status(400).json({ error: 'pages array is required' });
    }

    const normalized = pages
      .map((item) => ({
        documentId: item?.document_id || item?.documentId,
        page: item?.page ?? item?.pageNumber ?? item?.page_index,
      }))
      .filter((item) => item.documentId && Number.isFinite(item.page));

    if (!normalized.length) {
      return res.status(400).json({ error: 'pages must include documentId and page' });
    }

    const docIds = normalized.map((item) => item.documentId);
    const pageIndexes = normalized.map((item) => Number(item.page) - 1);

    const pageAssets = await pool.query(
      `WITH candidates AS (
         SELECT * FROM UNNEST($1::uuid[], $2::int[]) AS c(document_id, page_index)
       )
       SELECT ra.document_id AS "documentId",
              ra.page_index AS "pageIndex",
              ra.storage_path AS "storagePath"
         FROM rag_assets ra
         JOIN candidates c
           ON ra.document_id = c.document_id
          AND ra.page_index = c.page_index
        WHERE ra.asset_type IN ('page_image', 'raster')`,
      [docIds, pageIndexes]
    );

    const imageMap = new Map();
    await Promise.all(
      pageAssets.rows.map(async (row) => {
        try {
          const base64 = await loadImageAsBase64(row.storagePath);
          imageMap.set(`${row.documentId}:${row.pageIndex}`, base64);
        } catch (error) {
          console.warn(`Failed to load page image for ${row.documentId}:${row.pageIndex}: ${error.message}`);
        }
      })
    );

    const spansResult = await pool.query(
      `WITH candidates AS (
         SELECT * FROM UNNEST($1::uuid[], $2::int[]) AS c(document_id, page_index)
       )
       SELECT s.span_id AS "spanId",
              s.document_id AS "documentId",
              s.page_index AS "pageIndex",
              s.text,
              s.bbox,
              s.origin,
              s.confidence,
              s.page_only AS "pageOnly"
         FROM spans s
         JOIN candidates c
           ON s.document_id = c.document_id
          AND s.page_index = c.page_index
        ORDER BY s.document_id, s.page_index, s.span_index`,
      [docIds, pageIndexes]
    );

    const spansByPage = new Map();
    spansResult.rows.forEach((row) => {
      const key = `${row.documentId}:${row.pageIndex}`;
      if (!spansByPage.has(key)) {
        spansByPage.set(key, []);
      }
      spansByPage.get(key).push({
        spanId: row.spanId,
        page: row.pageIndex + 1,
        origin: row.origin,
        text: row.text,
        bbox: row.bbox,
        confidence: row.confidence,
        pageOnly: row.pageOnly,
      });
    });

    const responsePages = normalized.map((item) => {
      const pageIndex = Number(item.page) - 1;
      const key = `${item.documentId}:${pageIndex}`;
      return {
        documentId: item.documentId,
        page: Number(item.page),
        pageImage: imageMap.get(key) || null,
        spans: spansByPage.get(key) || [],
      };
    });

    res.json({ pages: responsePages });
  } catch (error) {
    next(error);
  }
});

export default router;
