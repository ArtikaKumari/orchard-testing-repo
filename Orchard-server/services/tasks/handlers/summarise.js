import { chatCompletion } from '../../openrouter/client.js';
import pool from '../../../config/database.js';
import {
  fetchDocumentRecord,
  fetchRelevantChunks,
  buildDocumentTextFromChunks,
} from '../utils.js';

const DEFAULT_MODEL = process.env.DEFAULT_SUMMARISE_MODEL || 'x-ai/grok-4-fast';
// ~100k tokens at 4 chars/token
const MAX_PROMPT_CHARS = parseInt(process.env.TASK_MAX_CONTEXT_CHARS, 10) || 400000;

export async function handleSummariseTask(taskRun, taskDefinition) {
  const documentId = taskRun.document_id;
  const document = await fetchDocumentRecord(documentId);

  if (!document) {
    throw new Error(`Document ${documentId} not found for summarisation`);
  }

  if (document.status !== 'ragorch-complete') {
    throw new Error('Document processing must be completed before generating a summary');
  }

  // Resolve user prompt: task run metadata > task definition default > hardcoded default
  const userPromptInstruction =
    taskRun.metadata?.userPrompt ||
    taskDefinition.default_user_prompt ||
    buildDefaultSummaryUserPrompt();

  // Use embedding-based retrieval with user prompt as the relevance query
  const chunks = await fetchRelevantChunks(documentId, userPromptInstruction, {
    maxChars: MAX_PROMPT_CHARS,
  });
  if (chunks.length === 0) {
    throw new Error('No chunks available for summarisation');
  }

  const documentText = buildDocumentTextFromChunks(chunks);
  const modelChoice =
    taskRun.metadata?.model ||
    taskDefinition.default_model ||
    DEFAULT_MODEL;

  // System prompt: task run override > task definition > hardcoded default
  const systemPrompt =
    taskRun.metadata?.prompt ||
    taskDefinition.prompt_template ||
    buildDefaultSummaryPrompt();

  // Build the full user message with the instruction and context
  const userMessage = `${userPromptInstruction}

Write a concise, factual summary in plain prose. Use the page markers in the source text to reference where key details were found (e.g., "Admission note on page 5"). Do not return JSON.

DOCUMENT CONTENT (with page markers):
${documentText}`;

  const response = await chatCompletion({
    model: modelChoice,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage },
    ],
    temperature: 0.3,
    // No maxTokens limit - reasoning models need full output budget for chain-of-thought
  });

  const output = response.choices[0].message.content?.trim() || '';

  await pool.query(
    `INSERT INTO task_run_outputs (task_run_id, content_type, data, summary)
     VALUES ($1, $2, $3::jsonb, $4)`,
    [
      taskRun.id,
      'text/plain',
      JSON.stringify({
        summary: output,
        model: modelChoice,
        tokensUsed: response.usage?.total_tokens || 0,
      }),
      output.slice(0, 160),
    ]
  );
}

export function buildDefaultSummaryPrompt() {
  return `You are a medicolegal analyst producing concise summaries for expert briefings.

Goals:
- Provide a single rich paragraph overview of the matter.
- Highlight key findings (diagnoses, treatments, complications, medico-legal issues) with supporting page numbers.
- Suggest any recommended follow-up steps if the documents imply further action.

Guidelines:
- Do not fabricate information. Only reference content present in the source.
- Cite pages using the markers provided in the source text.
- Return plain prose, not JSON.`;
}

export function buildDefaultSummaryUserPrompt() {
  return 'Produce a high-level summary of this medicolegal document, highlighting key findings and any recommended follow-up actions.';
}
