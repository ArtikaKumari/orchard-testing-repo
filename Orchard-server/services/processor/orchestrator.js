// services/processor/orchestrator.js
// Main document processing pipeline orchestrator

import fs from 'fs';
import path from 'path';
import pool from '../../config/database.js';
import pgvector from 'pgvector/pg';
import { embedTextBatch } from '../embeddings/index.js';
import { submitDocument, getJobResult } from '../ragorch/client.js';

const { toSql } = pgvector;

const STORAGE_ROOT = path.isAbsolute(process.env.DOCUMENT_ARTIFACTS_ROOT || '')
  ? process.env.DOCUMENT_ARTIFACTS_ROOT
  : path.resolve(
      process.env.DOCUMENT_ARTIFACTS_ROOT ||
        process.env.UPLOAD_DIR ||
        path.join(process.cwd(), 'uploads')
    );
const RAGORCH_STORAGE_ROOT =
  process.env.RAGORCH_STORAGE_ROOT || '/data/ragorch';

const fsp = fs.promises;

async function fetchRagSettings() {
  const result = await pool.query(
    `SELECT char_threshold,
            thumbnail_width,
            ocr_raster_dpi,
            enable_debug_logging,
            worker_threads,
            callback_timeout,
            request_timeout,
            updated_at
       FROM rag_settings
      LIMIT 1`
  );
  return result.rows[0] || null;
}

function ensurePdf(pathToPdf) {
  if (!fs.existsSync(pathToPdf)) {
    throw new Error(`PDF not found on disk: ${pathToPdf}`);
  }
}

function resolveDocumentRoot(storageRoot) {
  if (!storageRoot) {
    throw new Error('Document storage_root not set');
  }
  return path.isAbsolute(storageRoot) ? storageRoot : path.join(STORAGE_ROOT, storageRoot);
}

async function writeBuffer(documentRoot, relativePath, buffer) {
  const fullPath = path.join(documentRoot, relativePath);
  await fsp.mkdir(path.dirname(fullPath), { recursive: true });
  await fsp.writeFile(fullPath, buffer);
  return relativePath;
}

async function writeText(documentRoot, relativePath, content) {
  const fullPath = path.join(documentRoot, relativePath);
  await fsp.mkdir(path.dirname(fullPath), { recursive: true });
  await fsp.writeFile(fullPath, content, 'utf8');
  return relativePath;
}

async function writeJson(documentRoot, relativePath, data) {
  return writeText(documentRoot, relativePath, JSON.stringify(data, null, 2));
}

async function clearRagDirectory(documentRoot) {
  const ragDir = path.join(documentRoot, 'rag');
  await fsp.rm(ragDir, { recursive: true, force: true });
}

async function addRagAsset({
  documentId,
  pageIndex,
  assetType,
  storagePath,
  mimeType,
  metadata,
}) {
  const result = await pool.query(
    `INSERT INTO rag_assets (document_id, page_index, asset_type, storage_path, mime_type, metadata)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)
     RETURNING id`,
    [
      documentId,
      pageIndex,
      assetType,
      storagePath,
      mimeType || null,
      metadata ? JSON.stringify(metadata) : JSON.stringify({}),
    ]
  );
  return result.rows[0]?.id || null;
}

async function upsertSpans({
  documentId,
  pageIndex,
  spans,
}) {
  if (!spans || spans.length === 0) {
    return;
  }

  const values = [];
  const placeholders = spans.map((span, idx) => {
    const base = idx * 10;
    values.push(
      span.spanId,
      documentId,
      pageIndex,
      idx,
      span.text,
      span.bbox ? JSON.stringify(span.bbox) : null,
      span.origin || null,
      span.confidence ?? null,
      span.pageOnly ?? false,
      span.sourceAssetId || null
    );
    return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}::jsonb, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10})`;
  });

  await pool.query(
    `INSERT INTO spans (
        span_id,
        document_id,
        page_index,
        span_index,
        text,
        bbox,
        origin,
        confidence,
        page_only,
        source_asset_id
      )
      VALUES ${placeholders.join(', ')}
      ON CONFLICT (span_id) DO UPDATE SET
        document_id = EXCLUDED.document_id,
        page_index = EXCLUDED.page_index,
        span_index = EXCLUDED.span_index,
        text = EXCLUDED.text,
        bbox = EXCLUDED.bbox,
        origin = EXCLUDED.origin,
        confidence = EXCLUDED.confidence,
        page_only = EXCLUDED.page_only,
        source_asset_id = EXCLUDED.source_asset_id`,
    values
  );
}

export async function processDocument(documentId, pdfPath) {
  try {
    const docResult = await pool.query(
      `SELECT d.id,
              d.storage_root,
              d.original_filename,
              d.title,
              d.matter_id,
              m.matter_number,
              m.title AS matter_title,
              m.organisation_id,
              o.slug AS organisation_slug,
              o.display_name AS organisation_name,
              dc.code AS category_code
         FROM documents d
         JOIN matters m ON m.id = d.matter_id
         JOIN organisations o ON o.id = m.organisation_id
         JOIN document_categories dc ON dc.id = d.category_id
        WHERE d.id = $1`,
      [documentId]
    );

    if (docResult.rows.length === 0) {
      throw new Error(`Document ${documentId} not found`);
    }

    const document = docResult.rows[0];
    const ragSettings = await fetchRagSettings();

    const metadataForSubmission = {
      document_id: String(documentId),
      document_title: document.title || document.original_filename,
      matter_id: String(document.matter_id),
      matter_number: document.matter_number,
      matter_title: document.matter_title,
      organisation_id: String(document.organisation_id),
      organisation_slug: document.organisation_slug,
      organisation_name: document.organisation_name,
      category_code: document.category_code,
    };

    if (ragSettings) {
      metadataForSubmission.rag_settings = {
        char_threshold: ragSettings.char_threshold,
        thumbnail_width: ragSettings.thumbnail_width,
        ocr_raster_dpi: ragSettings.ocr_raster_dpi,
        enable_debug_logging: ragSettings.enable_debug_logging,
        worker_threads: ragSettings.worker_threads,
        callback_timeout: ragSettings.callback_timeout,
        request_timeout: ragSettings.request_timeout,
      };
      metadataForSubmission.rag_settings = JSON.stringify(metadataForSubmission.rag_settings);
    }

    ensurePdf(pdfPath);
    const response = await submitDocument(pdfPath, {
      documentId,
      metadata: metadataForSubmission,
    });
    const jobId = response.job_id;

    const metadataPatch = {
      ragorch: {
        jobId,
        stage: 'queued',
        submittedAt: new Date().toISOString(),
      },
      matter: {
        id: document.matter_id,
        number: document.matter_number,
        title: document.matter_title,
        organisationId: document.organisation_id,
      },
      category: {
        code: document.category_code,
      },
    };

    if (ragSettings) {
      metadataPatch.ragSettings = {
        charThreshold: ragSettings.char_threshold,
        thumbnailWidth: ragSettings.thumbnail_width,
        ocrRasterDpi: ragSettings.ocr_raster_dpi,
        enableDebugLogging: ragSettings.enable_debug_logging,
        workerThreads: ragSettings.worker_threads,
        callbackTimeout: ragSettings.callback_timeout,
        requestTimeout: ragSettings.request_timeout,
        updatedAt: ragSettings.updated_at,
      };
    }

    if (ragSettings) {
      metadataPatch.ragSettings = {
        charThreshold: ragSettings.char_threshold,
        thumbnailWidth: ragSettings.thumbnail_width,
        ocrRasterDpi: ragSettings.ocr_raster_dpi,
        enableDebugLogging: ragSettings.enable_debug_logging,
        workerThreads: ragSettings.worker_threads,
        callbackTimeout: ragSettings.callback_timeout,
        requestTimeout: ragSettings.request_timeout,
        updatedAt: ragSettings.updated_at,
      };
    }

    await pool.query(
      `UPDATE documents
         SET status = $1,
             metadata = COALESCE(metadata, '{}'::jsonb) || $2::jsonb,
             updated_at = NOW()
       WHERE id = $3`,
      ['ragorch-processing', JSON.stringify(metadataPatch), documentId]
    );

    console.log(`🚀 Submitted document ${documentId} to RAGorch (job ${jobId})`);
    return jobId;
  } catch (error) {
    console.error(`❌ Failed to submit document ${documentId} to RAGorch:`, error);
    await pool.query(
      `UPDATE documents
         SET status = $1,
             metadata = COALESCE(metadata, '{}'::jsonb) || $2::jsonb,
             updated_at = NOW()
       WHERE id = $3`,
      [
        'ragorch-failed',
        JSON.stringify({
          ragorch: {
            error: error.message,
            failedAt: new Date().toISOString(),
          },
        }),
        documentId,
      ]
    );
    throw error;
  }
}

export async function ingestRagorchResult(documentId, jobId) {
  const result = await getJobResult(jobId);
  const pages = result?.pages || [];
  const classificationCounts = {};

  const docResult = await pool.query(
    `SELECT d.id,
            d.storage_root,
            d.matter_id,
            d.original_filename,
            d.title,
            m.matter_number,
            m.title AS matter_title,
            m.organisation_id,
            dc.code AS category_code
       FROM documents d
       JOIN matters m ON m.id = d.matter_id
       JOIN document_categories dc ON dc.id = d.category_id
      WHERE d.id = $1`,
    [documentId]
  );

  if (docResult.rows.length === 0) {
    throw new Error(`Document ${documentId} not found during ingest`);
  }

  const document = docResult.rows[0];
  const documentRoot = resolveDocumentRoot(document.storage_root);

  await fsp.mkdir(documentRoot, { recursive: true });
  await clearRagDirectory(documentRoot);

  await pool.query('DELETE FROM rag_assets WHERE document_id = $1', [documentId]);
  await pool.query('DELETE FROM document_images WHERE document_id = $1', [documentId]);
  await pool.query('DELETE FROM document_chunks WHERE document_id = $1', [documentId]);
  await pool.query('DELETE FROM sub_documents WHERE document_id = $1', [documentId]);

  // Store bundle index (sub-documents) if available
  const bundleIndex = result?.bundle_index;
  if (bundleIndex && bundleIndex.sub_documents && bundleIndex.sub_documents.length > 0) {
    console.log(`📑 Storing ${bundleIndex.sub_documents.length} sub-documents for document ${documentId}`);
    
    for (const subDoc of bundleIndex.sub_documents) {
      try {
        await pool.query(
          `INSERT INTO sub_documents 
           (document_id, sub_doc_id, start_page, end_page, page_count,
            category, doc_type, subtype, specialty, practitioner,
            inferred_title, document_date, summary)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
          [
            documentId,
            subDoc.sub_doc_id,
            subDoc.start_page,
            subDoc.end_page,
            subDoc.page_count,
            subDoc.category,
            subDoc.doc_type,
            subDoc.subtype,
            subDoc.specialty || null,
            subDoc.practitioner || null,
            subDoc.inferred_title,
            subDoc.document_date || null,
            subDoc.summary || null,
          ]
        );
      } catch (error) {
        console.warn(
          `Failed to store sub-document ${subDoc.sub_doc_id} for document ${documentId}: ${error.message}`
        );
      }
    }
  }

  let chunkIndex = 0;
  let rasterCount = 0;
  let thumbnailCount = 0;
  let textAssetCount = 0;
  const contextSpanEntries = [];

  // Count pages with pre-computed embeddings from RAGorch
  const pagesWithEmbeddings = pages.filter(p => p.text_embedding && p.text_embedding.length > 0);
  console.log(`📦 RAGorch provided embeddings for ${pagesWithEmbeddings.length}/${pages.length} pages`);

  // Collect pages needing embeddings (fallback for older RAGorch or failed embeddings)
  const pagesNeedingEmbeddings = [];
  for (const page of pages) {
    const classification = page.classification || 'UNKNOWN';
    classificationCounts[classification] = (classificationCounts[classification] || 0) + 1;
    
    const { text } = selectPageText(page);
    if (text && text.trim() && !page.text_embedding) {
      pagesNeedingEmbeddings.push(page);
    }
  }

  // Fallback: compute embeddings for pages that don't have them
  if (pagesNeedingEmbeddings.length > 0) {
    console.log(`🔢 Computing embeddings for ${pagesNeedingEmbeddings.length} pages without pre-computed embeddings`);
    const maxEmbedChars = 12000;
    for (const page of pagesNeedingEmbeddings) {
      const { text } = selectPageText(page);
      if (!text || !text.trim()) {
        continue;
      }
      const trimmedText = text.length > maxEmbedChars ? text.slice(0, maxEmbedChars) : text;
      if (trimmedText.length < text.length) {
        console.log(
          `⚠️ Truncating embedding text for page ${page.page_index + 1} from ${text.length} to ${trimmedText.length} chars`
        );
      }
      try {
        const [embedding] = await embedTextBatch([trimmedText]);
        page.text_embedding = embedding || [];
      } catch (error) {
        console.error(`Fallback embedding failed for page ${page.page_index + 1}: ${error.message}`);
      }
    }
  }

  // Store chunks with embeddings (from RAGorch or fallback)
  const chunkIdByPageIndex = new Map();

  for (const page of pages) {
    const pageNumber = page.page_index + 1;
    const classification = page.classification || 'UNKNOWN';
    const { text, source } = selectPageText(page);
    let chunkId = null;

    if (text && text.trim()) {
      const embedding = page.text_embedding;
      
      if (embedding && embedding.length > 0) {
        try {
          const provenance = buildProvenance(page, source);
          const inserted = await pool.query(
            `INSERT INTO document_chunks (document_id, chunk_index, text, text_embedding, provenance)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING id`,
            [documentId, chunkIndex, text, toSql(embedding), provenance]
          );
          chunkId = inserted.rows[0]?.id ?? null;
          chunkIndex += 1;
        } catch (error) {
          console.warn(
            `Failed to store chunk for document ${documentId} page ${pageNumber}: ${error.message}`
          );
        }
      } else {
        console.warn(`No embedding available for document ${documentId} page ${pageNumber}`);
      }
    }
    
    chunkIdByPageIndex.set(page.page_index, chunkId);

    try {
      const assetSummary = await storePageAssets({
        documentId,
        documentRoot,
        storageRoot: document.storage_root,
        page,
        pageNumber,
      });

      if (assetSummary.rasterPath) rasterCount += 1;
      // Thumbnails removed from RAGorch pipeline
      textAssetCount += assetSummary.textAssetCount;
      if (assetSummary.contextSpans) {
        contextSpanEntries.push(assetSummary.contextSpans);
      }

      const classificationConfidence = parseFloat(
        page.metadata?.classification_confidence || '0'
      );
      const charCountRaw = parseInt(page.metadata?.char_count || '0', 10);
      const charCount = Number.isNaN(charCountRaw) ? null : charCountRaw;

  const imageMetadata = {
    classificationConfidence: Number.isNaN(classificationConfidence)
      ? null
      : classificationConfidence,
    charCount,
    fragments: page.fragments?.length || 0,
    mechanicalFragments: page.mechanical_fragments?.length || 0,
  };

      await pool.query(
        `INSERT INTO document_images
           (document_id, chunk_id, storage_path, image_embedding, classification, description, page_number, bbox)
         VALUES ($1, $2, $3, NULL, $4, $5, $6, $7::jsonb)`,
        [
          documentId,
          chunkId,
          assetSummary.rasterPath,
          classification,
          page.metadata?.summary ?? null,
          pageNumber,
          JSON.stringify(imageMetadata),
        ]
      );
    } catch (error) {
      console.warn(
        `Failed to persist assets for document ${documentId} page ${pageNumber}: ${error.message}`
      );
    }
  }

  let contextSpansMeta = null;
  if (contextSpanEntries.length > 0) {
    const totalSpanCount = contextSpanEntries.reduce((sum, entry) => sum + (entry.spanCount || 0), 0);
    const contextDir = path.join('rag', 'context-spans');
    const indexRelative = path.join(contextDir, 'index.json');
    const indexPayload = {
      version: 1,
      generatedAt: new Date().toISOString(),
      totalPages: pages.length,
      totalSpanPages: contextSpanEntries.length,
      totalSpans: totalSpanCount,
      pages: contextSpanEntries.map((entry) => ({
        page: entry.pageNumber,
        spanCount: entry.spanCount,
        assetId: entry.assetId,
        storagePath: entry.storagePath,
      })),
    };
    await writeJson(documentRoot, indexRelative, indexPayload);
    const indexDbPath = path.join(document.storage_root, indexRelative);
    const indexAssetId = await addRagAsset({
      documentId,
      pageIndex: null,
      assetType: 'context-spans-index',
      storagePath: indexDbPath,
      mimeType: 'application/json',
      metadata: {
        totalSpans: totalSpanCount,
        pages: contextSpanEntries.length,
      },
    });
    contextSpansMeta = {
      totalSpans: totalSpanCount,
      pages: contextSpanEntries.length,
      indexAssetId,
    };
  }

  const metadataPatch = {
    ragorch: {
      jobId,
      stage: 'complete',
      progress: 100,
      completedAt: result.completed_at,
      numPages: pages.length,
      chunkCount: chunkIndex,
      classifications: classificationCounts,
      storageRoot: document.storage_root,
    },
    totals: {
      chunks: chunkIndex,
      pages: pages.length,
      rasterImages: rasterCount,
      thumbnails: thumbnailCount,
      textAssets: textAssetCount,
      subDocuments: bundleIndex?.sub_documents?.length || 0,
    },
    matter: {
      id: document.matter_id,
      number: document.matter_number,
      title: document.matter_title,
    },
    category: {
      code: document.category_code,
    },
  };

  if (contextSpansMeta) {
    metadataPatch.contextSpans = contextSpansMeta;
  }

  const ragSettings = await fetchRagSettings();
  if (ragSettings) {
    metadataPatch.ragSettings = {
      charThreshold: ragSettings.char_threshold,
      thumbnailWidth: ragSettings.thumbnail_width,
      ocrRasterDpi: ragSettings.ocr_raster_dpi,
      enableDebugLogging: ragSettings.enable_debug_logging,
      workerThreads: ragSettings.worker_threads,
      callbackTimeout: ragSettings.callback_timeout,
      requestTimeout: ragSettings.request_timeout,
      updatedAt: ragSettings.updated_at,
    };
  }

  await pool.query(
    `UPDATE documents
       SET status = $1,
           processed_at = NOW(),
           metadata = COALESCE(metadata, '{}'::jsonb) || $2::jsonb,
           updated_at = NOW()
     WHERE id = $3`,
    ['ragorch-complete', JSON.stringify(metadataPatch), documentId]
  );

  console.log(
    `✅ Document ${documentId} ingested from RAGorch job ${jobId} (${chunkIndex} chunks)`
  );
}

export async function markRagorchFailure(documentId, jobId, errorMessage) {
  await pool.query(
    `UPDATE documents
       SET status = $1,
           metadata = COALESCE(metadata, '{}'::jsonb) || $2::jsonb,
           updated_at = NOW()
     WHERE id = $3`,
    [
      'ragorch-failed',
      JSON.stringify({
        ragorch: {
          jobId,
          stage: 'error',
          error: errorMessage,
          failedAt: new Date().toISOString(),
        },
      }),
      documentId,
    ]
  );
}

function selectPageText(page) {
  if (page?.text && page.text.trim()) {
    return { text: page.text.trim(), source: 'text' };
  }
  if (page?.markdown && page.markdown.trim()) {
    return { text: page.markdown.trim(), source: 'markdown' };
  }
  if (page?.mechanical_text && page.mechanical_text.trim()) {
    return { text: page.mechanical_text.trim(), source: 'mechanical' };
  }
  return { text: '', source: null };
}

function buildProvenance(page, source) {
  const fragments = (page.fragments || []).map((fragment) => ({
    text: fragment.text,
    bbox: fragment.bbox,
  }));

  const mechanicalFragments = (page.mechanical_fragments || []).map((fragment) => ({
    text: fragment.text,
    bbox: fragment.bbox,
  }));

  // Include spans with IDs for citation highlighting in PDF viewer
  const spans = (page.spans || []).map((span) => ({
    span_id: span.span_id,
    text: span.text?.substring(0, 100), // Truncate to save space
    bbox: span.bbox,
  }));

  return {
    source: 'ragorch',
    pages: [page.page_index + 1],
    classification: page.classification,
    textSource: source,
    fragments,
    mechanicalFragments,
    metadata: page.metadata || {},
    spans,
  };
}

async function storePageAssets({ documentId, documentRoot, storageRoot, page, pageNumber }) {
  const padded = String(pageNumber).padStart(4, '0');
  let rasterPath = null;
  let textAssetCount = 0;
  const assetIdsByType = new Map();

  if (page?.image_path) {
    const relative = path.join('rag', 'raster', `page-${padded}.png`);
    const saved = await copyRagorchAsset(page.image_path, documentRoot, relative);
    if (saved) {
      const dbPath = path.join(storageRoot, saved);
      rasterPath = dbPath;
      const assetId = await addRagAsset({
        documentId,
        pageIndex: page.page_index,
        assetType: 'raster',
        storagePath: dbPath,
        mimeType: 'image/png',
        metadata: {
          sourcePath: page.image_path,
        },
      });
      if (assetId) assetIdsByType.set('raster', assetId);
    }
  }


  if (page?.mechanical_text && page.mechanical_text.trim()) {
    const relative = path.join('rag', 'text', `page-${padded}-mechanical.txt`);
    await writeText(documentRoot, relative, page.mechanical_text);
    const dbPath = path.join(storageRoot, relative);
    const assetId = await addRagAsset({
      documentId,
      pageIndex: page.page_index,
      assetType: 'mechanical-text',
      storagePath: dbPath,
      mimeType: 'text/plain',
      metadata: {
        length: page.mechanical_text.length,
      },
    });
    if (assetId) assetIdsByType.set('mechanical-text', assetId);
    textAssetCount += 1;
  }

  if (page?.text && page.text.trim()) {
    const relative = path.join('rag', 'text', `page-${padded}-vlm.txt`);
    await writeText(documentRoot, relative, page.text);
    const dbPath = path.join(storageRoot, relative);
    const assetId = await addRagAsset({
      documentId,
      pageIndex: page.page_index,
      assetType: 'vlm-text',
      storagePath: dbPath,
      mimeType: 'text/plain',
      metadata: {
        classification: page.classification,
        classificationConfidence: page.metadata?.classification_confidence ?? null,
        classificationNotes: page.metadata?.classification_notes ?? null,
        textKind: 'combined',
        length: page.text.length,
      },
    });
    if (assetId) assetIdsByType.set('vlm-text', assetId);
    textAssetCount += 1;
  }

  if (page?.markdown && page.markdown.trim()) {
    const relative = path.join('rag', 'text', `page-${padded}.md`);
    await writeText(documentRoot, relative, page.markdown);
    const dbPath = path.join(storageRoot, relative);
    const assetId = await addRagAsset({
      documentId,
      pageIndex: page.page_index,
      assetType: 'markdown',
      storagePath: dbPath,
      mimeType: 'text/markdown',
      metadata: {
        classification: page.classification,
        classificationConfidence: page.metadata?.classification_confidence ?? null,
        classificationNotes: page.metadata?.classification_notes ?? null,
        length: page.markdown.length,
      },
    });
    if (assetId) assetIdsByType.set('markdown', assetId);
    textAssetCount += 1;
  }

  if (Array.isArray(page?.fragments) && page.fragments.length > 0) {
    const relative = path.join('rag', 'json', `page-${padded}-fragments.json`);
    await writeJson(documentRoot, relative, page.fragments);
    const dbPath = path.join(storageRoot, relative);
    const assetId = await addRagAsset({
      documentId,
      pageIndex: page.page_index,
      assetType: 'vlm-fragments',
      storagePath: dbPath,
      mimeType: 'application/json',
      metadata: {
        classification: page.classification,
        classificationConfidence: page.metadata?.classification_confidence ?? null,
        classificationNotes: page.metadata?.classification_notes ?? null,
        textKind: 'combined',
        count: page.fragments.length,
      },
    });
    if (assetId) assetIdsByType.set('vlm-fragments', assetId);
  }

  if (Array.isArray(page?.mechanical_fragments) && page.mechanical_fragments.length > 0) {
    const relative = path.join('rag', 'json', `page-${padded}-mechanical-fragments.json`);
    await writeJson(documentRoot, relative, page.mechanical_fragments);
    const dbPath = path.join(storageRoot, relative);
    const assetId = await addRagAsset({
      documentId,
      pageIndex: page.page_index,
      assetType: 'mechanical-fragments',
      storagePath: dbPath,
      mimeType: 'application/json',
      metadata: {
        count: page.mechanical_fragments.length,
      },
    });
    if (assetId) assetIdsByType.set('mechanical-fragments', assetId);
  }

  const pageJsonRelative = path.join('rag', 'json', `page-${padded}.json`);
  await writeJson(documentRoot, pageJsonRelative, page);
  const pageJsonDbPath = path.join(storageRoot, pageJsonRelative);
  const pageJsonAssetId = await addRagAsset({
    documentId,
    pageIndex: page.page_index,
    assetType: 'page-json',
    storagePath: pageJsonDbPath,
    mimeType: 'application/json',
    metadata: {
      classification: page.classification,
      classificationConfidence: page.metadata?.classification_confidence ?? null,
      classificationNotes: page.metadata?.classification_notes ?? null,
      charCount: page.metadata?.char_count ?? null,
      summary: page.metadata?.summary ?? null,
    },
  });
  if (pageJsonAssetId) assetIdsByType.set('page-json', pageJsonAssetId);

  const resolveSourceAssetId = (sourceId) => {
    if (!sourceId) return null;
    if (typeof sourceId === 'string' && sourceId.startsWith('assetType:')) {
      const assetType = sourceId.slice('assetType:'.length);
      return assetIdsByType.get(assetType) || null;
    }
    return sourceId;
  };

  const spanRecords = Array.isArray(page?.spans) ? page.spans : [];
  const spansPayload = spanRecords.map((span) => ({
    spanId: span.span_id,
    page: span.page,
    origin: span.origin,
    text: span.text,
    bbox: span.bbox ?? null,
    confidence: span.confidence ?? null,
    pageOnly: !!span.page_only,
    sourceAssetId: resolveSourceAssetId(span.source_asset_id),
  }));

  await upsertSpans({
    documentId,
    pageIndex: page.page_index,
    spans: spansPayload,
  });
  const contextRelative = path.join('rag', 'context-spans', `page-${padded}.json`);
  await writeJson(documentRoot, contextRelative, {
    page: page.page_index + 1,
    spans: spansPayload,
  });
  const contextDbPath = path.join(storageRoot, contextRelative);
  const contextAssetId = await addRagAsset({
    documentId,
    pageIndex: page.page_index,
    assetType: 'context-spans-page',
    storagePath: contextDbPath,
    mimeType: 'application/json',
    metadata: {
      spanCount: spansPayload.length,
    },
  });

  return {
    rasterPath,
    thumbnailPath: null,
    textAssetCount,
    contextSpans: {
      relativePath: contextRelative,
      storagePath: contextDbPath,
      assetId: contextAssetId,
      spanCount: spansPayload.length,
      pageNumber,
    },
  };
}

async function copyRagorchAsset(
  assetPath,
  documentRoot,
  relativePath
) {
  if (!assetPath) {
    return null;
  }

  const resolved = resolveRagorchPath(assetPath);
  try {
    const buffer = await fsp.readFile(resolved);
    return await writeBuffer(documentRoot, relativePath, buffer);
  } catch (error) {
    console.warn(`Failed to copy RAGorch asset ${resolved}: ${error.message}`);
    return null;
  }
}

function resolveRagorchPath(assetPath) {
  if (!assetPath) return null;
  if (path.isAbsolute(assetPath)) {
    return assetPath;
  }
  return path.join(RAGORCH_STORAGE_ROOT, assetPath);
}

export default {
  processDocument,
  ingestRagorchResult,
  markRagorchFailure,
};
