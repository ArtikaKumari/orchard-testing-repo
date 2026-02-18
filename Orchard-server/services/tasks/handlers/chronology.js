import { jsonrepair } from 'jsonrepair';
import { chatCompletion } from '../../openrouter/client.js';
import { getModelById } from '../../../config/chronology-models.js';
import pool from '../../../config/database.js';
import {
  fetchDocumentRecord,
  fetchDocumentRecords,
  fetchRelevantChunksMultiDoc,
  buildDocumentTextFromChunks,
} from '../utils.js';

const DEFAULT_MODEL = process.env.DEFAULT_CHRONOLOGY_MODEL || 'x-ai/grok-4-fast';
const MAX_SPANS_PER_PAGE = 400;
// ~100k tokens at 4 chars/token - used for span prompt budget
const MAX_PROMPT_CHARS = parseInt(process.env.TASK_MAX_CONTEXT_CHARS, 10) || 400000;

/**
 * Extract page order from chunks, grouped by document.
 * Returns Map<documentId, number[]> of page numbers in order.
 */
function extractPageOrderByDocument(chunks) {
  const byDoc = new Map();
  chunks.forEach((chunk) => {
    const docId = chunk.documentId;
    if (!byDoc.has(docId)) {
      byDoc.set(docId, { seen: new Set(), order: [] });
    }
    const entry = byDoc.get(docId);
    const pages = chunk.provenance?.pages || [];
    pages.forEach((pageNumber) => {
      if (!entry.seen.has(pageNumber)) {
        entry.seen.add(pageNumber);
        entry.order.push(pageNumber);
      }
    });
  });
  // Convert to simple Map<docId, number[]>
  const result = new Map();
  byDoc.forEach((entry, docId) => {
    result.set(docId, entry.order);
  });
  return result;
}

async function loadContextSpanPage(documentId, pageNumber) {
  const pageIndex = pageNumber - 1;
  try {
    const result = await pool.query(
      `SELECT span_id AS "spanId",
              $2::int AS "page",
              origin,
              text,
              bbox,
              confidence,
              page_only AS "pageOnly",
              source_asset_id AS "sourceAssetId"
         FROM spans
        WHERE document_id = $1
          AND page_index = $2
        ORDER BY span_index`,
      [documentId, pageIndex]
    );
    if (!result.rows.length) {
      return null;
    }
    return { page: pageNumber, spans: result.rows };
  } catch (error) {
    console.warn(`No context spans for page ${pageNumber}: ${error.message}`);
    return null;
  }
}

/**
 * Build span prompt for multiple documents.
 * Returns { prompt, spanLookup } where spanLookup is Map<spanId, { documentId, page, text }>
 */
async function buildMultiDocSpanPrompt(documentsMap, pageOrderByDoc, maxChars = MAX_PROMPT_CHARS) {
  const spanLookup = new Map();
  const allSections = [];
  let charCount = 0;

  for (const [docId, pageOrder] of pageOrderByDoc) {
    const doc = documentsMap.get(docId);
    if (pageOrder.length === 0) continue;

    const docLabel = doc.original_filename || doc.title || docId.slice(0, 8);

    for (const pageNumber of pageOrder) {
      const payload = await loadContextSpanPage(docId, pageNumber);
      if (!payload?.spans?.length) continue;

      const trimmed = payload.spans.slice(0, MAX_SPANS_PER_PAGE);
      const lines = trimmed.map((span) => `${span.spanId}: ${span.text}`);
      const sectionContent = `[DOC:${docLabel} PAGE ${pageNumber}]\n${lines.join('\n')}`;

      // Enforce character budget across all documents
      if (charCount + sectionContent.length > maxChars && allSections.length > 0) {
        console.log(`Span prompt budget reached at ${charCount} chars, stopping at page ${pageNumber} of doc ${docLabel}`);
        break;
      }

      trimmed.forEach((span) => {
        if (span?.spanId) {
          spanLookup.set(span.spanId, {
            documentId: docId,
            page: span.page,
            text: span.text,
          });
        }
      });

      allSections.push({
        documentId: docId,
        page: pageNumber,
        content: sectionContent,
      });
      charCount += sectionContent.length;
    }

    // Also break outer loop if budget exceeded
    if (charCount >= maxChars) break;
  }

  console.log(`Built multi-doc span prompt for ${allSections.length} page sections (${charCount} chars, budget ${maxChars})`);

  return {
    prompt: allSections.map((section) => section.content).join('\n\n'),
    spanLookup,
  };
}

/**
 * Build document text with document prefixes for multi-doc context.
 */
function buildMultiDocTextFromChunks(chunks, documentsMap) {
  return chunks
    .map((chunk) => {
      const doc = documentsMap.get(chunk.documentId);
      const docLabel = doc?.original_filename || doc?.title || chunk.documentId.slice(0, 8);
      const pages = chunk.provenance?.pages || [];
      const pagePrefix = pages.length > 0 ? `[DOC:${docLabel} PAGE ${pages[0]}]` : `[DOC:${docLabel}]`;
      return `${pagePrefix}\n${chunk.text}`;
    })
    .join('\n\n---\n\n');
}

/**
 * Normalise citation from model output, adding documentId.
 */
function normaliseCitation(rawCitation, fallbackPage, fallbackDocumentId, spanLookup) {
  if (!rawCitation) {
    return fallbackPage
      ? { documentId: fallbackDocumentId, page: fallbackPage, spanIds: [], pageOnly: true }
      : null;
  }

  const spanIdsRaw = Array.isArray(rawCitation.spanIds) ? rawCitation.spanIds : [];
  const validSpanIds = spanIdsRaw.filter(
    (spanId) => typeof spanId === 'string' && spanLookup.has(spanId)
  );

  if (validSpanIds.length > 0) {
    const firstSpan = spanLookup.get(validSpanIds[0]);
    const resolvedDocId = firstSpan?.documentId || rawCitation.documentId || fallbackDocumentId || null;
    const resolvedPage = firstSpan?.page || rawCitation.page || fallbackPage || null;
    return {
      documentId: resolvedDocId,
      page: resolvedPage,
      spanIds: validSpanIds,
      pageOnly: false,
    };
  }

  const resolvedPage = rawCitation.page || fallbackPage || null;
  const resolvedDocId = rawCitation.documentId || fallbackDocumentId || null;
  if (!resolvedPage) {
    return null;
  }
  return {
    documentId: resolvedDocId,
    page: resolvedPage,
    spanIds: [],
    pageOnly: true,
  };
}

export async function handleChronologyTask(taskRun, taskDefinition) {
  // Determine which documents to process
  const selectedDocuments = taskRun.metadata?.selectedDocuments;
  const documentIds = Array.isArray(selectedDocuments) && selectedDocuments.length > 0
    ? selectedDocuments
    : [taskRun.document_id];

  console.log(`Chronology task processing ${documentIds.length} document(s):`, documentIds);

  // Fetch all document records
  const documentsMap = await fetchDocumentRecords(documentIds);

  // Validate all documents exist and are processed
  for (const docId of documentIds) {
    const doc = documentsMap.get(docId);
    if (!doc) {
      throw new Error(`Document ${docId} not found for chronology task`);
    }
    if (doc.status !== 'ragorch-complete') {
      throw new Error(`Document ${doc.original_filename || docId} must be processed before generating chronology`);
    }
  }

  // Resolve user prompt: task run metadata > task definition default > hardcoded default
  const userPromptInstruction =
    taskRun.metadata?.userPrompt ||
    taskDefinition.default_user_prompt ||
    buildDefaultChronologyUserPrompt();

  // Use embedding-based retrieval across all documents
  const chunks = await fetchRelevantChunksMultiDoc(documentIds, userPromptInstruction, {
    maxChars: MAX_PROMPT_CHARS,
  });
  if (chunks.length === 0) {
    throw new Error('No chunks available for chronology generation');
  }

  // Build context - try span-based first, fall back to chunk text
  const pageOrderByDoc = extractPageOrderByDocument(chunks);
  let spanPrompt = null;
  let spanLookup = new Map();

  try {
    const spanResult = await buildMultiDocSpanPrompt(documentsMap, pageOrderByDoc, MAX_PROMPT_CHARS);
    if (spanResult.prompt?.trim()) {
      spanPrompt = spanResult.prompt;
      spanLookup = spanResult.spanLookup;
    }
  } catch (error) {
    console.warn(`Unable to build span inventory: ${error.message}`);
  }

  // Fall back to chunk-based text if no spans available
  const documentText = buildMultiDocTextFromChunks(chunks, documentsMap);

  const modelChoice =
    taskRun.metadata?.model ||
    taskDefinition.default_model ||
    DEFAULT_MODEL;

  // System prompt: task run override > task definition > hardcoded default
  const systemPrompt =
    taskRun.metadata?.prompt ||
    taskDefinition.prompt_template ||
    buildDefaultChronologyPrompt();

  const contextHeading = spanPrompt
    ? 'SPAN INVENTORY (spanId: text entries in reading order, grouped by document):'
    : 'DOCUMENT CONTENT (with document and page markers):';
  const contextBody = spanPrompt || documentText;

  // Build document ID mapping for the prompt
  const docIdMapping = Array.from(documentsMap.entries())
    .map(([id, doc]) => `- ${doc.original_filename || doc.title || id.slice(0, 8)}: ${id}`)
    .join('\n');

  // Build the full user message with the instruction and context
  const userMessage = `${userPromptInstruction}

Using the context below, produce a JSON chronology with two sections: an ordered timeline of events and a narrative summary. Cite the specific span IDs for every claim so the UI can highlight exact excerpts.

DOCUMENT ID MAPPING:
${docIdMapping}

${contextHeading}
${contextBody}

Return ONLY valid JSON matching this structure:
{
  "events": [
    {
      "date": "YYYY-MM-DD or best approximation",
      "type": "diagnosis|treatment|test|consultation|surgery|imaging|other",
      "description": "Concise description of the medical event",
      "provider": "Provider name or empty string",
      "citation": {
        "documentId": "uuid from the mapping above",
        "page": number,
        "spanIds": ["SpanID1", "SpanID2"],
        "pageOnly": boolean
      }
    }
  ],
  "narrative": [
    {
      "text": "Paragraph written as flowing prose. Embed inline references like [DocName Page 5: SPAN123] wherever appropriate.",
      "citations": [
        {
          "documentId": "uuid",
          "page": number,
          "spanIds": ["SpanID1"],
          "pageOnly": boolean
        }
      ]
    }
  ]
}`;

  const modelInfo = getModelById(modelChoice);

  const response = await chatCompletion({
    model: modelChoice,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage },
    ],
    temperature: 0.1,
    // No maxTokens limit - reasoning models need full output budget for chain-of-thought
  });

  const responseText = response.choices[0].message.content;
  const jsonMatch = responseText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('Chronology model did not return JSON output');
  }

  let chronology;
  try {
    chronology = JSON.parse(jsonMatch[0]);
  } catch (error) {
    chronology = JSON.parse(jsonrepair(jsonMatch[0]));
  }

  // Default document ID for citations without one (use primary document)
  const primaryDocId = taskRun.document_id;

  if (Array.isArray(chronology?.events)) {
    chronology.events = chronology.events.map((event) => {
      const citation = normaliseCitation(event.citation, event.page, primaryDocId, spanLookup);
      return {
        ...event,
        page: citation?.page ?? event.page ?? null,
        citation,
      };
    });
  }

  if (Array.isArray(chronology?.narrative)) {
    chronology.narrative = chronology.narrative.map((paragraph) => {
      const citations = Array.isArray(paragraph.citations)
        ? paragraph.citations
            .map((citation) => normaliseCitation(citation, null, primaryDocId, spanLookup))
            .filter(Boolean)
        : [];
      return {
        ...paragraph,
        citations,
      };
    });
  }

  const outputSummary = `${chronology.events?.length ?? 0} events · ${
    chronology.narrative?.length ?? 0
  } paragraphs · ${documentIds.length} doc(s)`;

  await pool.query(
    `INSERT INTO task_run_outputs (task_run_id, content_type, data, summary)
     VALUES ($1, $2, $3::jsonb, $4)`,
    [
      taskRun.id,
      'application/json',
      JSON.stringify({
        chronology,
        model: modelChoice,
        modelName: modelInfo?.name,
        tokensUsed: response.usage?.total_tokens || 0,
        documentIds, // Store which documents were processed
      }),
      outputSummary,
    ]
  );
}

export function buildDefaultChronologyPrompt() {
  return `You are a medicolegal AI assistant that creates detailed chronological summaries of musculoskeletal medical records.

Core duties:
1. Read every document and page marker and extract medically significant events (diagnoses, treatments, surgeries, imaging, consultations, plan changes, key symptoms).
2. Organize events chronologically with clear prose descriptions.
3. Produce a narrative under the heading "INITIAL AND SUBSEQUENT TREATMENT" that reads like flowing paragraphs rather than bullets. The opening paragraph should summarize immediate post-incident care (transport, triage, imaging, acute findings).

Critical requirements:
- Never invent names or data. Use only names found in the source.
- Focus on injuries/treatment relevant to the case. Skip admin noise and routine vitals unless they materially change care.
- When referencing imaging, include only the key findings.
- Every claim must cite the exact supporting span IDs using inline references like [DocName Page N: SPAN123] and include a JSON citation object with {documentId, page, spanIds, pageOnly}. If a span ID is unavailable, mark pageOnly=true and still provide the page and documentId.
- The documentId must be the UUID from the document mapping provided.
- If information spans two pages, cite the primary page where the quote appears.
- Use ISO dates when possible; otherwise describe the timeframe ("Early March 2024").
- Keep tone factual and professional.

WHAT TO CITE:
- Only cite spans containing substantial content: clinical notes, examination findings, diagnoses, treatment details, operative reports, discharge summaries, etc.
- Read the span text carefully before citing—the span ID you cite must contain the actual information supporting your claim.
- Do NOT cite spans that contain only: page numbers, reference codes, dates printed as headers/footers, form field labels, or other document metadata.
- If a span contains only a few words (e.g., "Page 2 of 147", "Ref: 240802G"), it is metadata—do not cite it.

Always return valid JSON matching the requested schema.`;
}

export function buildDefaultChronologyUserPrompt() {
  return 'Generate a detailed medical chronology from the index injury through to one month after first treatment. Focus on diagnoses, treatments, imaging, and consultations.';
}
