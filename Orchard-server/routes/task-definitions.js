// routes/task-definitions.js
// Admin endpoints for task configuration and task runs

import express from 'express';
import pool from '../config/database.js';
import { buildDefaultChronologyPrompt, buildDefaultChronologyUserPrompt } from '../services/tasks/handlers/chronology.js';
import { buildDefaultSummaryPrompt, buildDefaultSummaryUserPrompt } from '../services/tasks/handlers/summarise.js';
import { buildDefaultInitialTreatmentSystemPrompt, buildDefaultInitialTreatmentUserPrompt } from '../services/tasks/handlers/initial-treatment.js';
import { buildDefaultPastMedicalHistorySystemPrompt, buildDefaultPastMedicalHistoryUserPrompt } from '../services/tasks/handlers/past-medical-history.js';

const DEFAULT_TASK_MODELS = {
  chronology: process.env.DEFAULT_CHRONOLOGY_MODEL || 'x-ai/grok-4-fast',
  summarise: process.env.DEFAULT_SUMMARISE_MODEL || 'x-ai/grok-4-fast',
  'initial-treatment': process.env.DEFAULT_CHRONOLOGY_MODEL || 'x-ai/grok-4-fast',
  'past-medical-history': process.env.DEFAULT_CHRONOLOGY_MODEL || 'x-ai/grok-4-fast',
};

const DEFAULT_TASK_PROMPTS = {
  chronology: buildDefaultChronologyPrompt(),
  summarise: buildDefaultSummaryPrompt(),
  'initial-treatment': buildDefaultInitialTreatmentSystemPrompt(),
  'past-medical-history': buildDefaultPastMedicalHistorySystemPrompt(),
};

const DEFAULT_TASK_USER_PROMPTS = {
  chronology: buildDefaultChronologyUserPrompt(),
  summarise: buildDefaultSummaryUserPrompt(),
  'initial-treatment': buildDefaultInitialTreatmentUserPrompt(),
  'past-medical-history': buildDefaultPastMedicalHistoryUserPrompt(),
};

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const { mode } = req.query || {};
    const modeFilter =
      mode === 'sheldon' ? true : mode === 'facts' ? false : null;

    const result = await pool.query(
      `SELECT id,
              code,
              display_name AS "displayName",
              description,
              default_model AS "defaultModel",
              prompt_template AS "promptTemplate",
              default_user_prompt AS "defaultUserPrompt",
              is_sheldon AS "isSheldon",
              report_section_code AS "reportSectionCode",
              settings,
              created_at AS "createdAt",
              updated_at AS "updatedAt"
         FROM task_definitions
        ${modeFilter === null ? '' : 'WHERE is_sheldon = $1'}
        ORDER BY display_name`,
      modeFilter === null ? [] : [modeFilter]
    );
    const taskDefinitions = result.rows.map((task) => ({
      ...task,
      defaultModel: task.defaultModel || DEFAULT_TASK_MODELS[task.code] || null,
      promptTemplate: task.promptTemplate || DEFAULT_TASK_PROMPTS[task.code] || '',
      defaultUserPrompt: task.defaultUserPrompt || DEFAULT_TASK_USER_PROMPTS[task.code] || ''
    }));

    res.json({ taskDefinitions });
  } catch (error) {
    next(error);
  }
});

// Create new task definition
router.post('/', async (req, res, next) => {
  try {
    const {
      code,
      displayName,
      description,
      defaultModel,
      promptTemplate,
      defaultUserPrompt,
      isSheldon,
      settings
    } = req.body || {};

    if (!code || !displayName) {
      return res.status(400).json({ error: 'code and displayName are required' });
    }

    // Validate code format (lowercase, alphanumeric with hyphens)
    if (!/^[a-z0-9-]+$/.test(code)) {
      return res.status(400).json({ error: 'code must be lowercase alphanumeric with hyphens only' });
    }

    const isSheldonValue = typeof isSheldon === 'boolean' ? isSheldon : false;

    const result = await pool.query(
      `INSERT INTO task_definitions (code, display_name, description, default_model, prompt_template, default_user_prompt, is_sheldon, settings)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id,
                 code,
                 display_name AS "displayName",
                 description,
                 default_model AS "defaultModel",
                 prompt_template AS "promptTemplate",
                 default_user_prompt AS "defaultUserPrompt",
                 is_sheldon AS "isSheldon",
                 report_section_code AS "reportSectionCode",
                 settings,
                 created_at AS "createdAt",
                 updated_at AS "updatedAt"`,
      [code, displayName, description, defaultModel, promptTemplate, defaultUserPrompt, isSheldonValue, settings || {}]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error.code === '23505') { // unique violation
      return res.status(409).json({ error: 'Task definition with this code already exists' });
    }
    next(error);
  }
});

router.patch('/:code', async (req, res, next) => {
  try {
    const { code } = req.params;
    const {
      displayName,
      description,
      defaultModel,
      promptTemplate,
      defaultUserPrompt,
      isSheldon,
      settings
    } = req.body || {};

    const result = await pool.query(
      `UPDATE task_definitions
          SET display_name = COALESCE($2, display_name),
              description = COALESCE($3, description),
              default_model = COALESCE($4, default_model),
              prompt_template = COALESCE($5, prompt_template),
              default_user_prompt = COALESCE($6, default_user_prompt),
              is_sheldon = COALESCE($7, is_sheldon),
              settings = COALESCE($8, settings),
              updated_at = NOW()
        WHERE code = $1
        RETURNING id,
                  code,
                  display_name AS "displayName",
                  description,
                  default_model AS "defaultModel",
                  prompt_template AS "promptTemplate",
                  default_user_prompt AS "defaultUserPrompt",
                  is_sheldon AS "isSheldon",
                  report_section_code AS "reportSectionCode",
                  settings,
                  created_at AS "createdAt",
                  updated_at AS "updatedAt"`,
      [code, displayName, description, defaultModel, promptTemplate, defaultUserPrompt, isSheldon, settings]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Task definition not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

export default router;

