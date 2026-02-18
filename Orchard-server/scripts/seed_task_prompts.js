#!/usr/bin/env node
/**
 * Seed task definitions with their default prompts into the database.
 * This makes them editable via the Admin panel.
 * 
 * Run: node scripts/seed_task_prompts.js
 */

import pool from '../config/database.js';
import { buildDefaultChronologyPrompt, buildDefaultChronologyUserPrompt } from '../services/tasks/handlers/chronology.js';
import { buildDefaultSummaryPrompt, buildDefaultSummaryUserPrompt } from '../services/tasks/handlers/summarise.js';
import { buildDefaultInitialTreatmentSystemPrompt, buildDefaultInitialTreatmentUserPrompt } from '../services/tasks/handlers/initial-treatment.js';
import { buildDefaultPastMedicalHistorySystemPrompt, buildDefaultPastMedicalHistoryUserPrompt } from '../services/tasks/handlers/past-medical-history.js';

const TASK_PROMPTS = {
  chronology: {
    promptTemplate: buildDefaultChronologyPrompt(),
    defaultUserPrompt: buildDefaultChronologyUserPrompt(),
  },
  summarise: {
    promptTemplate: buildDefaultSummaryPrompt(),
    defaultUserPrompt: buildDefaultSummaryUserPrompt(),
  },
  'initial-treatment': {
    promptTemplate: buildDefaultInitialTreatmentSystemPrompt(),
    defaultUserPrompt: buildDefaultInitialTreatmentUserPrompt(),
  },
  'past-medical-history': {
    promptTemplate: buildDefaultPastMedicalHistorySystemPrompt(),
    defaultUserPrompt: buildDefaultPastMedicalHistoryUserPrompt(),
  },
};

async function seedTaskPrompts() {
  console.log('Seeding task prompts into database...\n');

  for (const [code, prompts] of Object.entries(TASK_PROMPTS)) {
    try {
      const result = await pool.query(
        `UPDATE task_definitions 
         SET prompt_template = $2,
             default_user_prompt = $3,
             updated_at = NOW()
         WHERE code = $1
         RETURNING code, display_name`,
        [code, prompts.promptTemplate, prompts.defaultUserPrompt]
      );

      if (result.rows.length > 0) {
        const { display_name } = result.rows[0];
        console.log(`✓ ${display_name} (${code})`);
        console.log(`  System prompt: ${prompts.promptTemplate.length} chars`);
        console.log(`  User prompt: ${prompts.defaultUserPrompt.length} chars\n`);
      } else {
        console.log(`⚠ Task ${code} not found in database - skipping`);
      }
    } catch (error) {
      console.error(`✗ Failed to seed ${code}:`, error.message);
    }
  }

  console.log('Done seeding task prompts.');
  await pool.end();
}

seedTaskPrompts().catch((error) => {
  console.error('Seed script failed:', error);
  process.exit(1);
});








