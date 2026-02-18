import pool from '../../config/database.js';
import pgvector from 'pgvector/pg';
import { embedText } from '../embeddings/index.js';

const { toSql } = pgvector;

// Default character budget (~100k tokens at 4 chars/token)
const DEFAULT_MAX_CHARS = parseInt(process.env.TASK_MAX_CONTEXT_CHARS, 10) || 400000;

export async function fetchDocumentRecord(documentId) {
  const result = await pool.query(
    `SELECT id,
            title,
            original_filename,
            status,
            storage_root
       FROM documents
      WHERE id = $1`,
    [documentId]
  );
  return result.rows[0] || null;
}

export async function fetchDocumentChunks(documentId) {
  const result = await pool.query(
    `SELECT chunk_index,
            text,
            provenance
       FROM document_chunks
      WHERE document_id = $1
      ORDER BY chunk_index`,
    [documentId]
  );
  return result.rows;
}

export function buildDocumentTextFromChunks(chunks) {
  return chunks
    .map((chunk) => {
      const pages = chunk.provenance?.pages || [];
      const pagePrefix = pages.length > 0 ? `[PAGE ${pages[0]}]` : '';
      return `${pagePrefix}\n${chunk.text}`;
    })
    .join('\n\n---\n\n');
}

/**
 * Fetch chunks most relevant to a query, up to a character budget.
 * Returns chunks re-sorted by chunk_index (page order) for narrative coherence.
 *
 * @param {string} documentId - UUID of the document
 * @param {string} query - The user prompt / relevance query to embed
 * @param {Object} options - Optional settings
 * @param {number} options.maxChars - Character budget (default ~100k tokens)
 * @returns {Promise<Array>} - Filtered, page-ordered chunks
 */
export async function fetchRelevantChunks(documentId, query, options = {}) {
  const { maxChars = DEFAULT_MAX_CHARS } = options;

  // Embed the query for similarity comparison
  let queryEmbedding;
  try {
    queryEmbedding = await embedText(query);
  } catch (error) {
    throw new Error(`Failed to embed query for relevance filtering: ${error.message}. Ensure embeddings are configured correctly.`);
  }

  // Fetch all chunks ranked by similarity to the query
  const result = await pool.query(
    `SELECT chunk_index,
            text,
            provenance,
            1 - (text_embedding <=> $1::vector) AS similarity
       FROM document_chunks
      WHERE document_id = $2
        AND text_embedding IS NOT NULL
      ORDER BY text_embedding <=> $1::vector`,
    [toSql(queryEmbedding), documentId]
  );

  if (result.rows.length === 0) {
    throw new Error(`No embedded chunks found for document ${documentId}. The document may not have been processed with embeddings enabled.`);
  }

  // Accumulate chunks until we hit the character budget
  const selected = [];
  let charCount = 0;

  for (const chunk of result.rows) {
    const len = chunk.text?.length || 0;
    // Always include at least one chunk, then stop if we'd exceed budget
    if (charCount + len > maxChars && selected.length > 0) {
      break;
    }
    selected.push(chunk);
    charCount += len;
  }

  console.log(
    `Selected ${selected.length}/${result.rows.length} chunks (${charCount} chars) for document ${documentId}`
  );

  // Re-sort by chunk_index to restore reading order
  selected.sort((a, b) => a.chunk_index - b.chunk_index);

  return selected;
}

/**
 * Fetch chunks from multiple documents, ranked globally by embedding similarity.
 * Returns chunks with documentId attached, re-sorted by (documentId, chunk_index).
 *
 * @param {string[]} documentIds - Array of document UUIDs
 * @param {string} query - The user prompt / relevance query to embed
 * @param {Object} options - Optional settings
 * @param {number} options.maxChars - Character budget (default ~100k tokens)
 * @returns {Promise<Array>} - Filtered chunks with documentId, ordered by doc then page
 */
export async function fetchRelevantChunksMultiDoc(documentIds, query, options = {}) {
  const { maxChars = DEFAULT_MAX_CHARS } = options;

  if (!documentIds || documentIds.length === 0) {
    throw new Error('No document IDs provided for multi-doc retrieval');
  }

  // Embed the query once
  let queryEmbedding;
  try {
    queryEmbedding = await embedText(query);
  } catch (error) {
    throw new Error(`Failed to embed query for relevance filtering: ${error.message}. Ensure embeddings are configured correctly.`);
  }

  // Fetch chunks from all documents, ranked by similarity globally
  const result = await pool.query(
    `SELECT document_id,
            chunk_index,
            text,
            provenance,
            1 - (text_embedding <=> $1::vector) AS similarity
       FROM document_chunks
      WHERE document_id = ANY($2::uuid[])
        AND text_embedding IS NOT NULL
      ORDER BY text_embedding <=> $1::vector`,
    [toSql(queryEmbedding), documentIds]
  );

  if (result.rows.length === 0) {
    throw new Error(`No embedded chunks found for documents ${documentIds.join(', ')}. Documents may not have been processed with embeddings enabled.`);
  }

  // Accumulate chunks until we hit the character budget
  const selected = [];
  let charCount = 0;

  for (const chunk of result.rows) {
    const len = chunk.text?.length || 0;
    if (charCount + len > maxChars && selected.length > 0) {
      break;
    }
    selected.push({
      ...chunk,
      documentId: chunk.document_id, // normalise to camelCase for JS
    });
    charCount += len;
  }

  // Log selection stats per document
  const docCounts = {};
  selected.forEach((c) => {
    docCounts[c.documentId] = (docCounts[c.documentId] || 0) + 1;
  });
  console.log(
    `Selected ${selected.length}/${result.rows.length} chunks (${charCount} chars) across ${Object.keys(docCounts).length} documents:`,
    docCounts
  );

  // Re-sort by (documentId, chunk_index) for coherent reading order per document
  selected.sort((a, b) => {
    if (a.documentId < b.documentId) return -1;
    if (a.documentId > b.documentId) return 1;
    return a.chunk_index - b.chunk_index;
  });

  return selected;
}

/**
 * Fetch multiple document records by ID.
 * @param {string[]} documentIds - Array of document UUIDs
 * @returns {Promise<Map<string, Object>>} - Map of documentId -> document record
 */
export async function fetchDocumentRecords(documentIds) {
  if (!documentIds || documentIds.length === 0) {
    return new Map();
  }

  const result = await pool.query(
    `SELECT id,
            title,
            original_filename,
            status,
            storage_root
       FROM documents
      WHERE id = ANY($1::uuid[])`,
    [documentIds]
  );

  const map = new Map();
  result.rows.forEach((row) => {
    map.set(row.id, row);
  });
  return map;
}

