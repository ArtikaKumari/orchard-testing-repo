// routes/query.js
// RAG query and search routes

import express from 'express';
import { retrieve } from '../services/rag/retriever.js';
import { generateAnswer } from '../services/rag/generator.js';
import { embedText } from '../services/embeddings/index.js';
import pgvector from 'pgvector/pg';
import pool from '../config/database.js';

const router = express.Router();
const { toSql } = pgvector;

// POST /api/query - Submit question and get answer with citations
router.post('/', async (req, res, next) => {
  try {
    const { query, documentId, topK = 5, includeImages = true } = req.body;

    if (!query) {
      return res.status(400).json({ error: 'Query is required' });
    }

    // Retrieve relevant chunks
    const retrievedChunks = await retrieve(query, documentId, { topK, includeImages });

    // Generate answer
    const answer = await generateAnswer(query, retrievedChunks);

    res.json({
      query,
      answer: answer.answer,
      citations: answer.citations,
      retrievedChunks: retrievedChunks.textChunks.length,
      retrievedImages: retrievedChunks.images.length
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/query/search - Search only (no answer generation)
router.post('/search', async (req, res, next) => {
  try {
    const { query, documentId, matterId, topK = 5, includeImages = true, includePageImages = true } = req.body;

    if (!query) {
      return res.status(400).json({ error: 'Query is required' });
    }

    // Retrieve relevant chunks
    const retrievedChunks = await retrieve(query, documentId, { topK, includeImages, includePageImages, matterId });

    res.json({
      query,
      textChunks: retrievedChunks.textChunks,
      images: retrievedChunks.images
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/query/matter-loi/:matterId - Get canonical LOI document ID for a matter
router.get('/matter-loi/:matterId', async (req, res, next) => {
  try {
    const { matterId } = req.params;
    const result = await pool.query(
      `SELECT canonical_loi_document_id,
              d.title AS loi_title,
              (SELECT COUNT(*) FROM document_chunks dc WHERE dc.document_id = m.canonical_loi_document_id) AS chunk_count
       FROM matters m
       LEFT JOIN documents d ON d.id = m.canonical_loi_document_id
       WHERE m.id = $1`,
      [matterId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Matter not found' });
    }
    const row = result.rows[0];
    res.json({
      loiDocumentId: row.canonical_loi_document_id,
      loiTitle: row.loi_title,
      chunkCount: parseInt(row.chunk_count) || 0,
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/query/embeddings - Generate embedding for text
router.post('/embeddings', async (req, res, next) => {
  try {
    const { text } = req.body;
    if (!text) {
      return res.status(400).json({ error: 'Text is required' });
    }
    const embedding = await embedText(text);
    res.json({ embedding });
  } catch (error) {
    next(error);
  }
});

// POST /api/query/page-rank - Rank candidate pages by query similarity
router.post('/page-rank', async (req, res, next) => {
  try {
    const { queryText, pageCandidates, topK = 8 } = req.body || {};
    if (!queryText || typeof queryText !== 'string') {
      return res.status(400).json({ error: 'queryText is required' });
    }
    if (!Array.isArray(pageCandidates) || pageCandidates.length === 0) {
      return res.status(400).json({ error: 'pageCandidates array is required' });
    }

    const normalized = pageCandidates
      .map((item) => ({
        documentId: item?.document_id || item?.documentId,
        page: item?.page ?? item?.pageNumber ?? item?.page_index,
      }))
      .filter((item) => item.documentId && Number.isFinite(item.page));

    if (!normalized.length) {
      return res.status(400).json({ error: 'pageCandidates must include documentId and page' });
    }

    const queryEmbedding = await embedText(queryText);
    const docIds = normalized.map((item) => item.documentId);
    const pageNumbers = normalized.map((item) => Number(item.page));
    const limit = Math.min(Math.max(parseInt(topK, 10) || 8, 1), 50);

    const result = await pool.query(
      `WITH candidates AS (
         SELECT * FROM UNNEST($2::uuid[], $3::int[]) AS c(document_id, page)
       )
       SELECT c.document_id AS "documentId",
              c.page AS "page",
              MAX(1 - (dc.text_embedding <=> $1::vector)) AS score
         FROM candidates c
         JOIN document_chunks dc
           ON dc.document_id = c.document_id
          AND (dc.provenance->'pages'->>0)::int = c.page
        WHERE dc.text_embedding IS NOT NULL
        GROUP BY c.document_id, c.page
        ORDER BY score DESC
        LIMIT $4`,
      [toSql(queryEmbedding), docIds, pageNumbers, limit]
    );

    res.json({ pages: result.rows });
  } catch (error) {
    next(error);
  }
});

// POST /api/query/keyword-search - Exact text matching (case-insensitive)
router.post('/keyword-search', async (req, res, next) => {
  try {
    const { query, matterId, documentId, limit = 20, includePageImages = true } = req.body;

    if (!query) {
      return res.status(400).json({ error: 'Query is required' });
    }

    if (!matterId) {
      return res.status(400).json({ error: 'matterId is required' });
    }

    // Cap limit at 100 to prevent excessive results
    const resultLimit = Math.min(Math.max(1, limit), 100);

    // Build the query with ILIKE for case-insensitive substring matching
    // Include sub-document metadata joined by page range
    const likePattern = `%${query}%`;
    
    let sqlQuery = `
      SELECT 
        c.id,
        c.document_id,
        c.chunk_index,
        c.text,
        c.provenance,
        d.original_filename AS filename,
        d.title AS document_title,
        -- Sub-document metadata (matched by page range)
        sd.sub_doc_id,
        sd.inferred_title AS sub_doc_title,
        sd.category AS sub_doc_category,
        sd.doc_type AS sub_doc_type,
        sd.subtype AS sub_doc_subtype,
        sd.specialty AS sub_doc_specialty,
        sd.practitioner AS sub_doc_practitioner,
        sd.document_date AS sub_doc_date,
        sd.start_page AS sub_doc_start_page,
        sd.end_page AS sub_doc_end_page,
        sd.page_count AS sub_doc_page_count
      FROM document_chunks c
      JOIN documents d ON c.document_id = d.id
      LEFT JOIN sub_documents sd ON sd.document_id = c.document_id
        AND ((c.provenance->'pages'->>0)::int - 1) BETWEEN sd.start_page AND sd.end_page
      WHERE c.text ILIKE $1
        AND d.matter_id = $2
    `;
    
    const params = [likePattern, matterId];
    
    if (documentId) {
      sqlQuery += ` AND c.document_id = $3`;
      params.push(documentId);
    }
    
    sqlQuery += ` ORDER BY d.created_at DESC, c.chunk_index ASC LIMIT $${params.length + 1}`;
    params.push(resultLimit);

    let textRows = (await pool.query(sqlQuery, params)).rows;

    console.log(`🔍 Keyword search: "${query}" in matter ${matterId} - found ${textRows.length} matches`);

    // Fetch page images if requested (same pattern as retriever.js)
    if (includePageImages && textRows.length > 0) {
      const { loadImageAsBase64 } = await import('../services/storage/index.js');
      
      // Identify unique (document_id, page_index) pairs
      const pageKeys = new Set();
      const docPageMap = new Map();

      textRows.forEach(row => {
        const pageNum = row.provenance?.pages?.[0] || 1;
        const pageIndex = pageNum - 1;
        const key = `${row.document_id}:${pageIndex}`;
        
        if (!pageKeys.has(key)) {
          pageKeys.add(key);
          docPageMap.set(key, { document_id: row.document_id, page_index: pageIndex });
        }
      });

      const uniquePages = Array.from(docPageMap.values());
      
      if (uniquePages.length > 0) {
        // Query rag_assets for page images
        const whereConditions = uniquePages.map((_, i) => 
          `(document_id = $${i * 2 + 1} AND page_index = $${i * 2 + 2})`
        ).join(' OR ');
        
        const queryParams = uniquePages.flatMap(p => [p.document_id, p.page_index]);
        
        const assetsQuery = `
          SELECT document_id, page_index, storage_path 
          FROM rag_assets 
          WHERE asset_type IN ('page_image', 'raster')
            AND (${whereConditions})
        `;
        
        const assetsResult = await pool.query(assetsQuery, queryParams);
        
        // Load images and attach to rows
        const assetMap = new Map();
        assetsResult.rows.forEach(row => {
          assetMap.set(`${row.document_id}:${row.page_index}`, row.storage_path);
        });
        
        // Load base64 in parallel
        await Promise.all(textRows.map(async (row) => {
          const pageNum = row.provenance?.pages?.[0] || 1;
          const pageIndex = pageNum - 1;
          const key = `${row.document_id}:${pageIndex}`;
          const storagePath = assetMap.get(key);
          
          if (storagePath) {
            try {
              row.page_image = await loadImageAsBase64(storagePath);
            } catch (err) {
              console.error(`Failed to load page image for ${key}:`, err.message);
              row.page_image = null;
            }
          }
        }));
      }
    }

    res.json({
      query,
      textChunks: textRows,
      images: []
    });
  } catch (error) {
    next(error);
  }
});

export default router;

