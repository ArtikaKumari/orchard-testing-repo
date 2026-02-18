import pool from '../../config/database.js';
import { handleChronologyTask } from './handlers/chronology.js';
import { handleSummariseTask } from './handlers/summarise.js';
import { handleInitialTreatmentTask } from './handlers/initial-treatment.js';
import { handlePastMedicalHistoryTask } from './handlers/past-medical-history.js';

const TASK_HANDLERS = {
  chronology: handleChronologyTask,
  summarise: handleSummariseTask,
  'initial-treatment': handleInitialTreatmentTask,
  'past-medical-history': handlePastMedicalHistoryTask,
};

export async function enqueueTaskRun(taskRunId) {
  setImmediate(() => {
    processTaskRun(taskRunId).catch((error) => {
      console.error(`Task run ${taskRunId} failed`, error);
    });
  });
}

async function processTaskRun(taskRunId) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const taskRunResult = await client.query(
      `SELECT tr.*,
              td.code AS task_code,
              td.prompt_template,
              td.default_model,
              td.default_user_prompt,
              m.id AS matter_id
         FROM task_runs tr
         JOIN task_definitions td ON td.id = tr.task_definition_id
         JOIN matters m ON m.id = tr.matter_id
        WHERE tr.id = $1
        FOR UPDATE`,
      [taskRunId]
    );

    if (taskRunResult.rows.length === 0) {
      throw new Error(`Task run ${taskRunId} not found`);
    }

    const taskRun = taskRunResult.rows[0];
    const handler = TASK_HANDLERS[taskRun.task_code];

    if (!handler) {
      throw new Error(`No handler registered for task ${taskRun.task_code}`);
    }

    await client.query(
      `UPDATE task_runs
          SET status = 'running',
              started_at = NOW(),
              updated_at = NOW(),
              progress = 5
        WHERE id = $1`,
      [taskRunId]
    );

    await client.query('COMMIT');

    await handler(taskRun, {
      default_model: taskRun.default_model,
      prompt_template: taskRun.prompt_template,
      default_user_prompt: taskRun.default_user_prompt,
    });

    await pool.query(
      `UPDATE task_runs
          SET status = 'succeeded',
              progress = 100,
              message = 'Completed successfully',
              completed_at = NOW(),
              updated_at = NOW()
        WHERE id = $1`,
      [taskRunId]
    );
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Task runner error', error);
    await pool.query(
      `UPDATE task_runs
          SET status = 'failed',
              progress = 0,
              message = $2,
              completed_at = NOW(),
              updated_at = NOW()
        WHERE id = $1`,
      [taskRunId, error.message]
    );
  } finally {
    client.release();
  }
}


