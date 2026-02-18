export async function fetchPageRasters(pool, pages) {
  const { loadImageAsBase64 } = await import('../storage/index.js');

  const whereConditions = pages
    .map((_, i) => `(document_id = $${i * 2 + 1} AND page_index = $${i * 2 + 2})`)
    .join(' OR ');

  const queryParams = pages.flatMap((p) => [
    p.document_id || p.documentId,
    (p.page || p.pageNumber || 1) - 1,
  ]);

  const assetsQuery = `
    SELECT document_id, page_index, storage_path
    FROM rag_assets
    WHERE asset_type IN ('page_image', 'raster')
      AND (${whereConditions})
  `;

  const assetsResult = await pool.query(assetsQuery, queryParams);

  const assetMap = new Map();
  assetsResult.rows.forEach((row) => {
    assetMap.set(`${row.document_id}:${row.page_index}`, row.storage_path);
  });

  return Promise.all(
    pages.map(async (p) => {
      const docId = p.document_id || p.documentId;
      const pageNum = p.page || p.pageNumber || 1;
      const pageIndex = pageNum - 1;
      const key = `${docId}:${pageIndex}`;
      const storagePath = assetMap.get(key);

      if (!storagePath) {
        return {
          document_id: docId,
          page: pageNum,
          raster: null,
          error: 'Page raster not found',
        };
      }

      try {
        const raster = await loadImageAsBase64(storagePath);
        return {
          document_id: docId,
          page: pageNum,
          raster,
        };
      } catch (err) {
        return {
          document_id: docId,
          page: pageNum,
          raster: null,
          error: err.message,
        };
      }
    })
  );
}
