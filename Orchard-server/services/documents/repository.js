export async function listDocumentsByMatter(pool, { matterId, status }) {
  let query = `
    SELECT d.id,
           d.original_filename AS "filename",
           d.title,
           d.status,
           d.metadata,
           d.storage_root AS "storageRoot",
           d.created_at AS "createdAt",
           d.updated_at AS "updatedAt",
           d.processed_at AS "processedAt",
           dc.code AS "categoryCode",
           dc.display_name AS "categoryName",
           (SELECT COUNT(*) FROM rag_assets ra WHERE ra.document_id = d.id AND ra.asset_type IN ('page_image', 'raster')) AS "pageCount"
      FROM documents d
      JOIN document_categories dc ON dc.id = d.category_id
     WHERE d.matter_id = $1
  `;

  const params = [matterId];
  if (status) {
    query += ` AND d.status = $2`;
    params.push(status);
  }

  query += ` ORDER BY d.created_at DESC`;

  const result = await pool.query(query, params);
  return result.rows;
}

export async function getDocumentDetails(pool, documentId) {
  const query = `
    SELECT d.id,
           d.original_filename AS "originalFilename",
           d.title,
           d.status,
           d.storage_root AS "storageRoot",
           d.metadata,
           d.created_at AS "createdAt",
           d.updated_at AS "updatedAt",
           d.processed_at AS "processedAt",
           m.id AS "matterId",
           m.title AS "matterTitle",
           m.matter_number AS "matterNumber",
           dc.code AS "categoryCode",
           dc.display_name AS "categoryName"
      FROM documents d
      JOIN matters m ON m.id = d.matter_id
      JOIN document_categories dc ON dc.id = d.category_id
     WHERE d.id = $1
  `;

  const result = await pool.query(query, [documentId]);
  return result.rows[0] || null;
}

export async function getDocumentStorageInfo(pool, documentId) {
  const result = await pool.query(
    `SELECT original_filename, storage_root, metadata  FROM documents WHERE id = $1`,
    [documentId]
  );
  return result.rows[0] || null;
}

export async function listRagAssets(pool, documentId) {
  const result = await pool.query(
    `SELECT id,
            page_index AS "pageIndex",
            asset_type AS "assetType",
            storage_path AS "storagePath",
            mime_type AS "mimeType",
            metadata,
            created_at AS "createdAt"
       FROM rag_assets
      WHERE document_id = $1
      ORDER BY page_index NULLS LAST, created_at`,
    [documentId]
  );
  return result.rows;
}

export async function getRagAsset(pool, { documentId, assetId }) {
  const result = await pool.query(
    `SELECT id,
            storage_path AS "storagePath",
            mime_type AS "mimeType"
       FROM rag_assets
      WHERE id = $1
        AND document_id = $2`,
    [assetId, documentId]
  );
  return result.rows[0] || null;
}

export async function getDocumentChunksAndImages(pool, documentId) {
  const chunksQuery = `
    SELECT id,
           chunk_index AS "chunkIndex",
           text,
           provenance,
           created_at AS "createdAt"
      FROM document_chunks
     WHERE document_id = $1
     ORDER BY chunk_index
  `;

  const imagesQuery = `
    SELECT id,
           classification,
           description,
           page_number AS "pageNumber",
           bbox,
           created_at AS "createdAt"
      FROM document_images
     WHERE document_id = $1
     ORDER BY page_number
  `;

  const [chunksResult, imagesResult] = await Promise.all([
    pool.query(chunksQuery, [documentId]),
    pool.query(imagesQuery, [documentId]),
  ]);

  return {
    chunks: chunksResult.rows,
    images: imagesResult.rows,
  };
}

export async function getDocumentStorageRootById(pool, documentId) {
  const result = await pool.query(
    `SELECT storage_root FROM documents WHERE id = $1`,
    [documentId]
  );
  if (result.rows.length === 0) {
    return { exists: false, storageRoot: null };
  }
  return { exists: true, storageRoot: result.rows[0].storage_root };
}

export async function getChunkContainingPage(pool, { documentId, page }) {
  const result = await pool.query(
    `SELECT c.text, c.provenance
     FROM document_chunks c
     WHERE c.document_id = $1
       AND c.provenance->'pages' @> $2::jsonb
     LIMIT 1`,
    [documentId, JSON.stringify([page])]
  );
  return result.rows[0] || null;
}

export async function getDocumentForReprocess(pool, documentId) {
  const result = await pool.query(
    `SELECT id,
            storage_root AS "storageRoot",
            original_filename AS "originalFilename",
            status
       FROM documents
      WHERE id = $1`,
    [documentId]
  );
  return result.rows[0] || null;
}

export async function getDocumentForSubDocuments(pool, documentId) {
  const result = await pool.query(
    `SELECT id, original_filename FROM documents WHERE id = $1`,
    [documentId]
  );
  return result.rows[0] || null;
}

export async function listSubDocuments(pool, documentId) {
  const result = await pool.query(
    `SELECT 
       id,
       sub_doc_id AS "subDocId",
       start_page AS "startPage",
       end_page AS "endPage",
       page_count AS "pageCount",
       category,
       doc_type AS "docType",
       subtype,
       specialty,
       practitioner,
       inferred_title AS "inferredTitle",
       document_date AS "documentDate",
       summary,
       created_at AS "createdAt"
     FROM sub_documents
     WHERE document_id = $1
     ORDER BY start_page ASC`,
    [documentId]
  );
  return result.rows;
}
