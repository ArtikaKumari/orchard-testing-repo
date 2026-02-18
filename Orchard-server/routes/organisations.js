// routes/organisations.js
// Organisation and matter management (including document uploads)

import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';
import pool from '../config/database.js';
import { processDocument } from '../services/processor/orchestrator.js';
import { enqueueTaskRun } from '../services/tasks/runner.js';
import { setCanonicalLOI, extractLOI } from '../services/loi/extraction.js';

const router = express.Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadDir = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '../uploads'));

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`)
});

const upload = multer({
  storage,
  limits: {
    fileSize: 150 * 1024 * 1024,
    files: 10
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'));
    }
  }
});

async function getOrganisationById(orgId) {
  const result = await pool.query(
    `SELECT id, slug, display_name AS "displayName"
       FROM organisations
      WHERE id = $1`,
    [orgId]
  );
  return result.rows[0];
}

async function getMatterById(orgId, matterId) {
  const result = await pool.query(
    `SELECT m.id,
            m.organisation_id AS "organisationId",
            m.matter_number AS "matterNumber",
            m.title,
            m.status,
            m.date_of_instruction AS "dateOfInstruction",
            m.expert_name AS "expertName",
            m.canonical_loi_document_id AS "canonicalLoiDocumentId",
            m.clickup_task_id AS "clickupTaskId",
            m.document_storage_url AS "documentStorageUrl",
            m.integration_metadata AS "integrationMetadata",
            m.metadata
       FROM matters m
      WHERE m.id = $1
        AND m.organisation_id = $2`,
    [matterId, orgId]
  );
  return result.rows[0];
}

async function resolveCategoryId(categoryCode) {
  if (!categoryCode) return null;
  const result = await pool.query(
    `SELECT id FROM document_categories WHERE code = $1`,
    [categoryCode.toUpperCase()]
  );
  return result.rows[0]?.id ?? null;
}

router.get('/', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT o.id,
              o.slug,
              o.display_name AS "displayName",
              o.created_at AS "createdAt",
              COUNT(m.id) AS "matterCount"
         FROM organisations o
         LEFT JOIN matters m ON m.organisation_id = o.id
        GROUP BY o.id
        ORDER BY o.display_name`
    );
    res.json({ organisations: result.rows });
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { slug, displayName } = req.body || {};
    if (!slug || !displayName) {
      return res.status(400).json({ error: 'slug and displayName are required' });
    }

    const result = await pool.query(
      `INSERT INTO organisations (slug, display_name)
       VALUES ($1, $2)
       RETURNING id, slug, display_name AS "displayName", created_at AS "createdAt"`,
      [slug, displayName]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.get('/:orgId/matters', async (req, res, next) => {
  try {
    const { orgId } = req.params;
    const organisation = await getOrganisationById(orgId);
    if (!organisation) {
      return res.status(404).json({ error: 'Organisation not found' });
    }

    const result = await pool.query(
      `SELECT m.id,
              m.matter_number AS "matterNumber",
              m.title,
              m.status,
              m.date_of_instruction AS "dateOfInstruction",
              m.expert_name AS "expertName",
              m.canonical_loi_document_id AS "canonicalLoiDocumentId",
            m.clickup_task_id AS "clickupTaskId",
            m.document_storage_url AS "documentStorageUrl",
            m.integration_metadata AS "integrationMetadata",
              m.metadata,
              m.created_at AS "createdAt",
              m.updated_at AS "updatedAt"
         FROM matters m
        WHERE m.organisation_id = $1
        ORDER BY m.created_at DESC`,
      [orgId]
    );

    res.json({
      organisation,
      matters: result.rows
    });
  } catch (error) {
    next(error);
  }
});

router.post('/:orgId/matters', async (req, res, next) => {
  try {
    const { orgId } = req.params;
    const organisation = await getOrganisationById(orgId);
    if (!organisation) {
      return res.status(404).json({ error: 'Organisation not found' });
    }

    const {
      matterNumber,
      title,
      dateOfInstruction,
      expertName,
      status = 'open',
      metadata = {}
    } = req.body || {};

    if (!matterNumber || !title) {
      return res.status(400).json({ error: 'matterNumber and title are required' });
    }

    const result = await pool.query(
      `INSERT INTO matters (
         organisation_id,
         matter_number,
         title,
         date_of_instruction,
         expert_name,
         status,
         metadata
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id,
                 organisation_id AS "organisationId",
                 matter_number AS "matterNumber",
                 title,
                 status,
                 date_of_instruction AS "dateOfInstruction",
                 expert_name AS "expertName",
                 clickup_task_id AS "clickupTaskId",
                 document_storage_url AS "documentStorageUrl",
                 integration_metadata AS "integrationMetadata",
                 metadata,
                 created_at AS "createdAt",
                 updated_at AS "updatedAt"`,
      [orgId, matterNumber, title, dateOfInstruction || null, expertName || null, status, metadata]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.get('/:orgId/matters/:matterId', async (req, res, next) => {
  try {
    const { orgId, matterId } = req.params;
    const organisation = await getOrganisationById(orgId);
    if (!organisation) {
      return res.status(404).json({ error: 'Organisation not found' });
    }

    const matter = await getMatterById(orgId, matterId);
    if (!matter) {
      return res.status(404).json({ error: 'Matter not found' });
    }

    const documents = await pool.query(
      `SELECT d.id,
              d.original_filename AS "originalFilename",
              d.title,
              d.status,
              d.metadata,
              d.created_at AS "createdAt",
              d.updated_at AS "updatedAt",
              d.processed_at AS "processedAt",
              dc.code AS "categoryCode",
              dc.display_name AS "categoryName"
         FROM documents d
         JOIN document_categories dc ON dc.id = d.category_id
        WHERE d.matter_id = $1
        ORDER BY d.created_at DESC`,
      [matterId]
    );

    res.json({
      organisation,
      matter,
      documents: documents.rows
    });
  } catch (error) {
    next(error);
  }
});

router.post('/:orgId/matters/:matterId/documents', upload.array('files', 10), async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { orgId, matterId } = req.params;
    const { categoryCode, title } = req.body || {};
    const files = req.files || [];

    if (files.length === 0) {
      return res.status(400).json({ error: 'No files uploaded' });
    }

    const organisation = await getOrganisationById(orgId);
    if (!organisation) {
      return res.status(404).json({ error: 'Organisation not found' });
    }

    const matter = await getMatterById(orgId, matterId);
    if (!matter) {
      return res.status(404).json({ error: 'Matter not found' });
    }

    const categoryId = await resolveCategoryId(categoryCode);
    if (!categoryId) {
      return res.status(400).json({ error: 'Unknown document category' });
    }

    await client.query('BEGIN');

    const createdDocuments = [];
    const processingJobs = [];

    for (const file of files) {
      const documentId = randomUUID();
      const storageRoot = path.join(documentId);
      const documentDir = path.join(uploadDir, storageRoot);
      const sourceDir = path.join(documentDir, 'source');
      fs.mkdirSync(sourceDir, { recursive: true });

      const originalName = file.originalname;
      const destPath = path.join(sourceDir, originalName);
      fs.renameSync(file.path, destPath);

      const friendlyTitle = title || path.parse(originalName).name;

      const metadataPayload = {
        upload: {
          size: file.size,
          uploadedAt: new Date().toISOString(),
          uploader: 'system'
        }
      };

      const insertResult = await client.query(
        `INSERT INTO documents (
           id,
           matter_id,
           category_id,
           original_filename,
           title,
           status,
           storage_root,
           metadata
         )
         VALUES ($1, $2, $3, $4, $5, 'uploaded', $6, $7::jsonb)
         RETURNING id,
                   original_filename AS "originalFilename",
                   title,
                   status,
                   created_at AS "createdAt",
                   updated_at AS "updatedAt"
        `,
        [
          documentId,
          matterId,
          categoryId,
          originalName,
          friendlyTitle,
          storageRoot,
          JSON.stringify(metadataPayload)
        ]
      );

      const documentRecord = insertResult.rows[0];

      createdDocuments.push({
        ...documentRecord,
        storageRoot,
        categoryCode: categoryCode.toUpperCase()
      });

      processingJobs.push({ documentId, destPath });
    }

    await client.query('COMMIT');

    processingJobs.forEach(({ documentId, destPath }) => {
      processDocument(documentId, destPath).catch((err) => {
        console.error(`Error processing document ${documentId}:`, err);
      });
    });

    res.status(202).json({
      message: 'Documents uploaded successfully, processing started',
      documents: createdDocuments
    });
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
});

// ============================================================================
// Matter-Level Task Runs
// ============================================================================

/**
 * List all task runs for a matter
 */
router.get('/:orgId/matters/:matterId/tasks', async (req, res, next) => {
  try {
    const { orgId, matterId } = req.params;

    const organisation = await getOrganisationById(orgId);
    if (!organisation) {
      return res.status(404).json({ error: 'Organisation not found' });
    }

    const matter = await getMatterById(orgId, matterId);
    if (!matter) {
      return res.status(404).json({ error: 'Matter not found' });
    }

    const result = await pool.query(
      `SELECT tr.id,
              tr.status,
              tr.progress,
              tr.message,
              tr.requested_by AS "requestedBy",
              tr.metadata,
              tr.created_at AS "createdAt",
              tr.updated_at AS "updatedAt",
              tr.started_at AS "startedAt",
              tr.completed_at AS "completedAt",
              td.code AS "taskCode",
              td.display_name AS "taskName",
              latest.summary AS "latestSummary",
              latest.content_type AS "latestContentType",
              latest.storage_path AS "latestStoragePath",
              latest.data AS "latestData"
         FROM task_runs tr
         JOIN task_definitions td ON td.id = tr.task_definition_id
         LEFT JOIN LATERAL (
           SELECT tro.summary,
                  tro.content_type,
                  tro.storage_path,
                  tro.data
             FROM task_run_outputs tro
            WHERE tro.task_run_id = tr.id
            ORDER BY tro.created_at DESC
            LIMIT 1
         ) AS latest ON TRUE
        WHERE tr.matter_id = $1
        ORDER BY tr.created_at DESC`,
      [matterId]
    );

    res.json({ taskRuns: result.rows });
  } catch (error) {
    next(error);
  }
});

/**
 * Get a specific task run with outputs
 */
router.get('/:orgId/matters/:matterId/tasks/:taskRunId', async (req, res, next) => {
  try {
    const { orgId, matterId, taskRunId } = req.params;

    const organisation = await getOrganisationById(orgId);
    if (!organisation) {
      return res.status(404).json({ error: 'Organisation not found' });
    }

    const matter = await getMatterById(orgId, matterId);
    if (!matter) {
      return res.status(404).json({ error: 'Matter not found' });
    }

    const taskRunResult = await pool.query(
      `SELECT tr.id,
              tr.status,
              tr.progress,
              tr.message,
              tr.requested_by AS "requestedBy",
              tr.metadata,
              tr.created_at AS "createdAt",
              tr.updated_at AS "updatedAt",
              tr.started_at AS "startedAt",
              tr.completed_at AS "completedAt",
              td.code AS "taskCode",
              td.display_name AS "taskName"
         FROM task_runs tr
         JOIN task_definitions td ON td.id = tr.task_definition_id
        WHERE tr.id = $1
          AND tr.matter_id = $2`,
      [taskRunId, matterId]
    );

    if (taskRunResult.rows.length === 0) {
      return res.status(404).json({ error: 'Task run not found' });
    }

    const outputsResult = await pool.query(
      `SELECT id,
              content_type AS "contentType",
              storage_path AS "storagePath",
              data,
              summary,
              created_at AS "createdAt"
         FROM task_run_outputs
        WHERE task_run_id = $1
        ORDER BY created_at DESC`,
      [taskRunId]
    );

    res.json({
      ...taskRunResult.rows[0],
      outputs: outputsResult.rows,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Create a new task run for a matter
 */
router.post('/:orgId/matters/:matterId/tasks', async (req, res, next) => {
  try {
    const { orgId, matterId } = req.params;
    const { taskCode, requestedBy, metadata = {} } = req.body || {};

    if (!taskCode) {
      return res.status(400).json({ error: 'taskCode is required' });
    }

    const organisation = await getOrganisationById(orgId);
    if (!organisation) {
      return res.status(404).json({ error: 'Organisation not found' });
    }

    const matter = await getMatterById(orgId, matterId);
    if (!matter) {
      return res.status(404).json({ error: 'Matter not found' });
    }

    // Validate selectedDocuments if provided
    const selectedDocuments = metadata.selectedDocuments || [];
    if (selectedDocuments.length === 0) {
      return res.status(400).json({ error: 'metadata.selectedDocuments is required and must contain at least one document ID' });
    }

    // Verify all selected documents belong to this matter
    const docCheckResult = await pool.query(
      `SELECT id FROM documents WHERE id = ANY($1::uuid[]) AND matter_id = $2`,
      [selectedDocuments, matterId]
    );
    if (docCheckResult.rows.length !== selectedDocuments.length) {
      return res.status(400).json({ error: 'One or more selected documents do not belong to this matter' });
    }

    const taskDefinitionResult = await pool.query(
      `SELECT id,
              code,
              display_name AS "displayName"
         FROM task_definitions
        WHERE code = $1`,
      [taskCode]
    );

    if (taskDefinitionResult.rows.length === 0) {
      return res.status(404).json({ error: 'Task definition not found' });
    }

    const definition = taskDefinitionResult.rows[0];

    // Use the first selected document as the primary document_id (for backwards compatibility)
    const primaryDocumentId = selectedDocuments[0];

    const insertResult = await pool.query(
      `INSERT INTO task_runs (
         task_definition_id,
         matter_id,
         document_id,
         status,
         progress,
         message,
         requested_by,
         metadata
       )
       VALUES ($1, $2, $3, 'queued', 0, 'Task enqueued', $4, $5)
       RETURNING id,
                 status,
                 progress,
                 message,
                 requested_by AS "requestedBy",
                 metadata,
                 created_at AS "createdAt",
                 updated_at AS "updatedAt",
                 started_at AS "startedAt",
                 completed_at AS "completedAt"`,
      [definition.id, matterId, primaryDocumentId, requestedBy || null, JSON.stringify(metadata)]
    );

    const taskRun = {
      ...insertResult.rows[0],
      taskCode: definition.code,
      taskName: definition.displayName,
    };

    enqueueTaskRun(taskRun.id).catch((error) => {
      console.error(`Failed to enqueue task run ${taskRun.id}`, error);
    });

    res.status(202).json({
      taskRun: {
        ...taskRun,
      }
    });
  } catch (error) {
    next(error);
  }
});

// PATCH /:orgId/matters/:matterId/canonical-loi - Set or change the canonical LOI
router.patch('/:orgId/matters/:matterId/canonical-loi', async (req, res, next) => {
  try {
    const { orgId, matterId } = req.params;
    const { documentId } = req.body || {};

    if (!documentId) {
      return res.status(400).json({ error: 'documentId is required' });
    }

    const organisation = await getOrganisationById(orgId);
    if (!organisation) {
      return res.status(404).json({ error: 'Organisation not found' });
    }

    const matter = await getMatterById(orgId, matterId);
    if (!matter) {
      return res.status(404).json({ error: 'Matter not found' });
    }

    // Verify document belongs to this matter and is an LOI
    const docResult = await pool.query(
      `SELECT d.id, dc.code AS category_code
         FROM documents d
         JOIN document_categories dc ON dc.id = d.category_id
        WHERE d.id = $1 AND d.matter_id = $2`,
      [documentId, matterId]
    );

    if (docResult.rows.length === 0) {
      return res.status(404).json({ error: 'Document not found in this matter' });
    }

    if (docResult.rows[0].category_code !== 'LOI') {
      return res.status(400).json({ error: 'Document is not categorised as an LOI' });
    }

    await setCanonicalLOI(matterId, documentId);

    // Re-run extraction (fire-and-forget)
    extractLOI(documentId).catch(err => {
      console.error(`[LOI] Re-extraction after canonical change failed:`, err.message);
    });

    res.json({
      message: 'Canonical LOI updated',
      canonicalLoiDocumentId: documentId,
    });
  } catch (error) {
    next(error);
  }
});

export default router;

