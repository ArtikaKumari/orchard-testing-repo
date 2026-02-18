import pool from '../../../config/database.js';
import { enqueueTaskRun } from '../../../services/tasks/runner.js';
import {
  createQueuedTaskRun,
  documentExists,
  getTaskDefinitionByCode,
  getTaskRunById,
  listTaskRunOutputs,
  listTaskRuns,
} from '../../../services/documents/task-runs.js';

export async function listDocumentTaskRuns(req, res, next) {
  try {
    const { documentId } = req.params;
    const taskRuns = await listTaskRuns(pool, documentId);
    res.json({ taskRuns });
  } catch (error) {
    next(error);
  }
}

export async function getDocumentTaskRun(req, res, next) {
  try {
    const { documentId, taskRunId } = req.params;
    const taskRun = await getTaskRunById(pool, documentId, taskRunId);
    if (!taskRun) {
      return res.status(404).json({ error: 'Task run not found' });
    }

    const outputs = await listTaskRunOutputs(pool, taskRunId);
    res.json({
      ...taskRun,
      outputs,
    });
  } catch (error) {
    next(error);
  }
}

export async function createDocumentTaskRun(req, res, next) {
  try {
    const { documentId } = req.params;
    const { taskCode, requestedBy, metadata = {} } = req.body || {};

    if (!taskCode) {
      return res.status(400).json({ error: 'taskCode is required' });
    }

    const exists = await documentExists(pool, documentId);
    if (!exists) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const definition = await getTaskDefinitionByCode(pool, taskCode);
    if (!definition) {
      return res.status(404).json({ error: 'Task definition not found' });
    }

    const taskRun = {
      ...(await createQueuedTaskRun(pool, {
        taskDefinitionId: definition.id,
        documentId,
        requestedBy,
        metadata,
      })),
      taskCode: definition.code,
      taskName: definition.displayName,
    };

    enqueueTaskRun(taskRun.id).catch((error) => {
      console.error(`Failed to enqueue task run ${taskRun.id}`, error);
    });

    res.status(202).json({
      taskRun: {
        ...taskRun,
      },
    });
  } catch (error) {
    next(error);
  }
}
