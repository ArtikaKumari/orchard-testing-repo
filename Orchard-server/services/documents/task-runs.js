export async function documentExists(pool, documentId) {
  const result = await pool.query(
    `SELECT id FROM documents WHERE id = $1`,
    [documentId]
  );
  return result.rows.length > 0;
}

export async function getTaskDefinitionByCode(pool, taskCode) {
  const result = await pool.query(
    `SELECT id,
            code,
            display_name AS "displayName"
       FROM task_definitions
      WHERE code = $1`,
    [taskCode]
  );

  return result.rows[0] || null;
}

export async function listTaskRuns(pool, documentId) {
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
      WHERE tr.document_id = $1
      ORDER BY tr.created_at DESC`,
    [documentId]
  );

  return result.rows;
}

export async function getTaskRunById(pool, documentId, taskRunId) {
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
            td.display_name AS "taskName"
       FROM task_runs tr
       JOIN task_definitions td ON td.id = tr.task_definition_id
      WHERE tr.id = $1
        AND tr.document_id = $2`,
    [taskRunId, documentId]
  );

  return result.rows[0] || null;
}

export async function listTaskRunOutputs(pool, taskRunId) {
  const result = await pool.query(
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

  return result.rows;
}

export async function createQueuedTaskRun(pool, {
  taskDefinitionId,
  documentId,
  requestedBy,
  metadata = {},
}) {
  const result = await pool.query(
    `INSERT INTO task_runs (
       task_definition_id,
       document_id,
       status,
       progress,
       message,
       requested_by,
       metadata
     )
     VALUES ($1, $2, 'queued', 0, 'Task enqueued', $3, $4)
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
    [taskDefinitionId, documentId, requestedBy || null, JSON.stringify(metadata)]
  );

  return result.rows[0];
}
