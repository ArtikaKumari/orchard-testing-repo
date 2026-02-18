// services/rag/retriever.js
// Vector search retrieval for multimodal queries

import pool from '../../config/database.js';
import { embedText } from '../embeddings/index.js';
import { loadImageAsBase64 } from '../storage/index.js';
import pgvector from 'pgvector/pg';

const { toSql } = pgvector;

/**
 * Retrieve relevant chunks and images for a query
 * @param {string} query - Search query
 * @param {string} documentId - Optional document ID to scope search
 * @param {Object} options - Retrieval options
 * @returns {Promise<Object>} - Retrieved text chunks and images
 */
export async function retrieve(query, documentId = null, options = {}) {
  const { topK = 5, includeImages = true, includePageImages = true, matterId = null } = options;
  const docFilter = documentId ?? null;
  const matterFilter = matterId ?? null;

  console.log(`🔍 Retrieving for query: "${query}"`);
  
  // Generate query embedding
  const queryEmbedding = await embedText(query);
  console.log(`✓ Generated query embedding (dim: ${queryEmbedding.length})`);

  // Search text chunks using vector similarity
  // Join sub_documents to get sub-document context for each chunk
  const textResults = await pool.query(
    `SELECT 
       c.id,
       c.document_id,
       c.chunk_index,
       c.text,
       c.provenance,
       c.text_embedding, -- Include embedding for re-ranking
       d.original_filename AS filename,
       d.title AS document_title,
       1 - (c.text_embedding <=> $1::vector) as similarity,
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
     WHERE ($2::uuid IS NULL OR c.document_id = $2)
       AND ($4::uuid IS NULL OR d.matter_id = $4)
       AND c.text_embedding IS NOT NULL
     ORDER BY c.text_embedding <=> $1::vector
     LIMIT $3`,
    [toSql(queryEmbedding), docFilter, topK, matterFilter]
  );

  let textRows = textResults.rows;

  if (textRows.length === 0) {
    console.warn('No vector matches found, falling back to keyword search');
    const likeParam = `%${query}%`;
    const params = [likeParam];
    let filterClause = '';
    if (docFilter) {
      filterClause = ' AND c.document_id = $2';
      params.push(docFilter);
    }
    params.push(topK);
    const limitIndex = params.length;
    const fallbackResults = await pool.query(
      `SELECT 
         c.id,
         c.document_id,
         c.chunk_index,
         c.text,
         c.provenance,
         c.text_embedding, -- Include embedding
         d.original_filename AS filename,
         d.title AS document_title,
         NULL as similarity,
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
       WHERE c.text ILIKE $1${filterClause}
       ORDER BY c.created_at DESC
       LIMIT $${limitIndex}`,
      params
    );
    textRows = fallbackResults.rows;
    console.log(`✓ Keyword fallback found ${textRows.length} text chunks`);
  } else {
    console.log(`✓ Found ${textRows.length} relevant text chunks`);
  }

  // Fetch page images if requested
  if (includePageImages && textRows.length > 0) {
    console.log('🖼️ Fetching page images for retrieved chunks...');
    
    // 1. Identify unique (document_id, page_index) pairs
    const pageKeys = new Set();
    const docPageMap = new Map(); // "docId:pageIndex" -> { docId, pageIndex }

    textRows.forEach(row => {
      const pageNum = row.provenance?.pages?.[0] || 1;
      const pageIndex = pageNum - 1;
      const key = `${row.document_id}:${pageIndex}`;
      
      if (!pageKeys.has(key)) {
        pageKeys.add(key);
        docPageMap.set(key, { document_id: row.document_id, page_index: pageIndex });
      }
    });

    // 2. Query rag_assets for these pages
    // We construct a WHERE clause like: (document_id = $1 AND page_index = $2) OR ...
    // Or simpler: fetch all page images for these documents and filter in memory if list is small
    // But better to be precise.
    
    const uniquePages = Array.from(docPageMap.values());
    
    if (uniquePages.length > 0) {
      // Construct WHERE clause dynamically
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
      
      // 3. Load images and attach to rows
      const assetMap = new Map(); // "docId:pageIndex" -> storage_path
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

  // Optionally search images (extracted figures/charts)
  let imageResults = { rows: [] };
  if (includeImages) {
    // For now, return images associated with retrieved chunks
    // In future, implement proper vision embedding search
    const chunkIds = textRows.map(r => r.id);
    
    if (chunkIds.length > 0) {
      imageResults = await pool.query(
        `SELECT 
           i.id,
           i.document_id,
           i.chunk_id,
           i.classification,
           i.description,
           i.page_number,
           i.bbox,
           i.storage_path
         FROM document_images i
         WHERE i.chunk_id = ANY($1::uuid[])
         ORDER BY i.page_number
         LIMIT $2`,
        [chunkIds, Math.ceil(topK / 2)]
      );
      
      console.log(`✓ Found ${imageResults.rows.length} relevant images`);
    }
  }

  return {
    textChunks: textRows,
    images: imageResults.rows
  };
}

/**
 * Build citation information from retrieved chunks
 * @param {Array} chunks - Retrieved chunks
 * @returns {Array} - Citation objects
 */
export function buildCitations(chunks) {
  return chunks.map((chunk, index) => ({
    index: index + 1,
    documentId: chunk.document_id,
    filename: chunk.filename,
    pages: chunk.provenance?.pages || [],
    chunkIndex: chunk.chunk_index,
    similarity: chunk.similarity
  }));
}

export default {
  retrieve,
  buildCitations
};
