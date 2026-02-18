// routes/admin.js
// Administrative endpoints for orchestration settings

import express from 'express';
import pool from '../config/database.js';

const router = express.Router();

async function ensureSettingsRow() {
  await pool.query(
    `INSERT INTO rag_settings (
       char_threshold,
       thumbnail_width,
       ocr_raster_dpi,
       enable_debug_logging,
       worker_threads,
       callback_timeout,
       request_timeout
     )
     SELECT 150, 320, 120, FALSE, 2, 30, 120
     WHERE NOT EXISTS (SELECT 1 FROM rag_settings)`
  );
}

router.get('/settings', async (req, res, next) => {
  try {
    await ensureSettingsRow();
    const result = await pool.query(
      `SELECT char_threshold AS "charThreshold",
              thumbnail_width AS "thumbnailWidth",
              ocr_raster_dpi AS "ocrRasterDpi",
              enable_debug_logging AS "enableDebugLogging",
              worker_threads AS "workerThreads",
              callback_timeout AS "callbackTimeout",
              request_timeout AS "requestTimeout",
              updated_at AS "updatedAt"
         FROM rag_settings
        LIMIT 1`
    );

    if (result.rows.length === 0) {
      return res.status(500).json({ error: 'Failed to load RAG settings' });
    }

    res.json({ settings: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

router.patch('/settings', async (req, res, next) => {
  try {
    await ensureSettingsRow();
    const {
      charThreshold,
      thumbnailWidth,
      ocrRasterDpi,
      enableDebugLogging,
      workerThreads,
      callbackTimeout,
      requestTimeout,
    } = req.body || {};

    const result = await pool.query(
      `UPDATE rag_settings
          SET char_threshold = COALESCE($1, char_threshold),
              thumbnail_width = COALESCE($2, thumbnail_width),
              ocr_raster_dpi = COALESCE($3, ocr_raster_dpi),
              enable_debug_logging = COALESCE($4, enable_debug_logging),
              worker_threads = COALESCE($5, worker_threads),
              callback_timeout = COALESCE($6, callback_timeout),
              request_timeout = COALESCE($7, request_timeout),
              updated_at = NOW()
        WHERE id = (SELECT id FROM rag_settings LIMIT 1)
        RETURNING char_threshold AS "charThreshold",
                  thumbnail_width AS "thumbnailWidth",
                  ocr_raster_dpi AS "ocrRasterDpi",
                  enable_debug_logging AS "enableDebugLogging",
                  worker_threads AS "workerThreads",
                  callback_timeout AS "callbackTimeout",
                  request_timeout AS "requestTimeout",
                  updated_at AS "updatedAt"`,
      [
        typeof charThreshold === 'number' ? Math.round(charThreshold) : null,
        typeof thumbnailWidth === 'number' ? Math.round(thumbnailWidth) : null,
        typeof ocrRasterDpi === 'number' ? Math.round(ocrRasterDpi) : null,
        typeof enableDebugLogging === 'boolean' ? enableDebugLogging : null,
        typeof workerThreads === 'number' ? Math.max(1, Math.round(workerThreads)) : null,
        typeof callbackTimeout === 'number' ? Math.max(1, Math.round(callbackTimeout)) : null,
        typeof requestTimeout === 'number' ? Math.max(1, Math.round(requestTimeout)) : null,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(500).json({ error: 'Failed to update RAG settings' });
    }

    res.json({ settings: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/admin/ragorch
 * Get RAGorch-specific settings including model selection and prompts
 */
router.get('/ragorch', async (req, res, next) => {
  try {
    await ensureSettingsRow();

    // Get settings
    const settingsResult = await pool.query(
      `SELECT
        char_threshold AS "charThreshold",
        similarity_threshold AS "similarityThreshold",
        ocr_backend AS "ocrBackend",
        classification_model_primary AS "classificationModelPrimary",
        classification_model_secondary AS "classificationModelSecondary",
        classification_model_tertiary AS "classificationModelTertiary",
        markdown_model_primary AS "markdownModelPrimary",
        markdown_model_secondary AS "markdownModelSecondary",
        markdown_model_tertiary AS "markdownModelTertiary",
        description_model_primary AS "descriptionModelPrimary",
        description_model_secondary AS "descriptionModelSecondary",
        description_model_tertiary AS "descriptionModelTertiary",
        ocr_model_primary AS "ocrModelPrimary",
        ocr_model_secondary AS "ocrModelSecondary",
        ocr_model_tertiary AS "ocrModelTertiary",
        embedding_model_primary AS "embeddingModelPrimary",
        embedding_model_secondary AS "embeddingModelSecondary",
        updated_at AS "updatedAt"
      FROM rag_settings
      LIMIT 1`
    );

    // Get RAGorch prompts
    const promptsResult = await pool.query(
      `SELECT
        id,
        service,
        name,
        description,
        content,
        created_at AS "createdAt",
        updated_at AS "updatedAt"
      FROM prompts
      WHERE service = 'ragorch'
      ORDER BY name`
    );

    res.json({
      settings: settingsResult.rows[0] || {},
      prompts: promptsResult.rows,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PATCH /api/admin/ragorch
 * Update RAGorch-specific settings
 */
router.patch('/ragorch', async (req, res, next) => {
  try {
    await ensureSettingsRow();
    const {
      charThreshold,
      similarityThreshold,
      ocrBackend,
      classificationModelPrimary,
      classificationModelSecondary,
      classificationModelTertiary,
      markdownModelPrimary,
      markdownModelSecondary,
      markdownModelTertiary,
      descriptionModelPrimary,
      descriptionModelSecondary,
      descriptionModelTertiary,
      ocrModelPrimary,
      ocrModelSecondary,
      ocrModelTertiary,
      embeddingModelPrimary,
      embeddingModelSecondary,
    } = req.body || {};

    const result = await pool.query(
      `UPDATE rag_settings
          SET char_threshold = COALESCE($1, char_threshold),
              similarity_threshold = COALESCE($2, similarity_threshold),
              ocr_backend = COALESCE($3, ocr_backend),
              classification_model_primary = COALESCE($4, classification_model_primary),
              classification_model_secondary = COALESCE($5, classification_model_secondary),
              classification_model_tertiary = COALESCE($6, classification_model_tertiary),
              markdown_model_primary = COALESCE($7, markdown_model_primary),
              markdown_model_secondary = COALESCE($8, markdown_model_secondary),
              markdown_model_tertiary = COALESCE($9, markdown_model_tertiary),
              description_model_primary = COALESCE($10, description_model_primary),
              description_model_secondary = COALESCE($11, description_model_secondary),
              description_model_tertiary = COALESCE($12, description_model_tertiary),
              ocr_model_primary = COALESCE($13, ocr_model_primary),
              ocr_model_secondary = COALESCE($14, ocr_model_secondary),
              ocr_model_tertiary = COALESCE($15, ocr_model_tertiary),
              embedding_model_primary = COALESCE($16, embedding_model_primary),
              embedding_model_secondary = COALESCE($17, embedding_model_secondary),
              updated_at = NOW()
        WHERE id = (SELECT id FROM rag_settings LIMIT 1)
        RETURNING
          char_threshold AS "charThreshold",
          similarity_threshold AS "similarityThreshold",
          ocr_backend AS "ocrBackend",
          classification_model_primary AS "classificationModelPrimary",
          classification_model_secondary AS "classificationModelSecondary",
          classification_model_tertiary AS "classificationModelTertiary",
          markdown_model_primary AS "markdownModelPrimary",
          markdown_model_secondary AS "markdownModelSecondary",
          markdown_model_tertiary AS "markdownModelTertiary",
          description_model_primary AS "descriptionModelPrimary",
          description_model_secondary AS "descriptionModelSecondary",
          description_model_tertiary AS "descriptionModelTertiary",
          ocr_model_primary AS "ocrModelPrimary",
          ocr_model_secondary AS "ocrModelSecondary",
          ocr_model_tertiary AS "ocrModelTertiary",
          embedding_model_primary AS "embeddingModelPrimary",
          embedding_model_secondary AS "embeddingModelSecondary",
          updated_at AS "updatedAt"`,
      [
        typeof charThreshold === 'number' ? Math.round(charThreshold) : null,
        typeof similarityThreshold === 'number' ? similarityThreshold : null,
        typeof ocrBackend === 'string' ? ocrBackend : null,
        typeof classificationModelPrimary === 'string' ? classificationModelPrimary : null,
        typeof classificationModelSecondary === 'string' ? classificationModelSecondary : null,
        typeof classificationModelTertiary === 'string' ? classificationModelTertiary : null,
        typeof markdownModelPrimary === 'string' ? markdownModelPrimary : null,
        typeof markdownModelSecondary === 'string' ? markdownModelSecondary : null,
        typeof markdownModelTertiary === 'string' ? markdownModelTertiary : null,
        typeof descriptionModelPrimary === 'string' ? descriptionModelPrimary : null,
        typeof descriptionModelSecondary === 'string' ? descriptionModelSecondary : null,
        typeof descriptionModelTertiary === 'string' ? descriptionModelTertiary : null,
        typeof ocrModelPrimary === 'string' ? ocrModelPrimary : null,
        typeof ocrModelSecondary === 'string' ? ocrModelSecondary : null,
        typeof ocrModelTertiary === 'string' ? ocrModelTertiary : null,
        typeof embeddingModelPrimary === 'string' ? embeddingModelPrimary : null,
        typeof embeddingModelSecondary === 'string' ? embeddingModelSecondary : null,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(500).json({ error: 'Failed to update RAGorch settings' });
    }

    res.json({ settings: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

export default router;

