export async function clearDocumentDerivedData(pool, documentId) {
  await pool.query('DELETE FROM rag_assets WHERE document_id = $1', [documentId]);
  await pool.query('DELETE FROM document_images WHERE document_id = $1', [documentId]);
  await pool.query('DELETE FROM document_chunks WHERE document_id = $1', [documentId]);
}

export async function resetDocumentToUploaded(pool, documentId) {
  await pool.query(
    `UPDATE documents 
       SET status = 'uploaded',
           processed_at = NULL,
           updated_at = NOW()
     WHERE id = $1`,
    [documentId]
  );
}

export async function getDocumentForDeletion(client, documentId) {
  const result = await client.query(
    `SELECT id,
            matter_id AS "matterId",
            storage_root AS "storageRoot",
            original_filename AS "originalFilename",
            title,
            status
       FROM documents
      WHERE id = $1
      FOR UPDATE`,
    [documentId]
  );
  return result.rows[0] || null;
}

export async function listDocumentRagAssetPaths(client, documentId) {
  const result = await client.query(
    `SELECT storage_path AS "storagePath"
       FROM rag_assets
      WHERE document_id = $1
        AND storage_path IS NOT NULL`,
    [documentId]
  );
  return result.rows.map((row) => row.storagePath);
}

export async function listDocumentTaskOutputPaths(client, documentId) {
  const result = await client.query(
    `SELECT tro.storage_path AS "storagePath"
       FROM task_run_outputs tro
       JOIN task_runs tr ON tr.id = tro.task_run_id
      WHERE tr.document_id = $1
        AND tro.storage_path IS NOT NULL`,
    [documentId]
  );
  return result.rows.map((row) => row.storagePath);
}

export async function deleteDocumentRecord(client, documentId) {
  await client.query(`DELETE FROM documents WHERE id = $1`, [documentId]);
}
