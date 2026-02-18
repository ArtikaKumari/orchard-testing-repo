import { jsonrepair } from 'jsonrepair';
import { chatCompletion } from '../../openrouter/client.js';
import { getModelById } from '../../../config/chronology-models.js';
import pool from '../../../config/database.js';
import {
  fetchDocumentRecords,
  fetchRelevantChunksMultiDoc,
} from '../utils.js';

const DEFAULT_MODEL = process.env.DEFAULT_CHRONOLOGY_MODEL || 'x-ai/grok-4-fast';
const MAX_SPANS_PER_PAGE = 400;
const MAX_PROMPT_CHARS = parseInt(process.env.TASK_MAX_CONTEXT_CHARS, 10) || 400000;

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
  const result = new Map();
  byDoc.forEach((entry, docId) => {
    result.set(docId, entry.order);
  });
  return result;
}

async function loadContextSpanPage(documentId, pageNumber) {
  try {
    const pageIndex = pageNumber - 1;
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

export async function handlePastMedicalHistoryTask(taskRun, taskDefinition) {
  const selectedDocuments = taskRun.metadata?.selectedDocuments;
  const documentIds = Array.isArray(selectedDocuments) && selectedDocuments.length > 0
    ? selectedDocuments
    : [taskRun.document_id];

  console.log(`Past Medical History task processing ${documentIds.length} document(s):`, documentIds);

  const documentsMap = await fetchDocumentRecords(documentIds);

  for (const docId of documentIds) {
    const doc = documentsMap.get(docId);
    if (!doc) {
      throw new Error(`Document ${docId} not found for past medical history task`);
    }
    if (doc.status !== 'ragorch-complete') {
      throw new Error(`Document ${doc.original_filename || docId} must be processed before generating past medical history`);
    }
  }

  const userPromptInstruction =
    taskRun.metadata?.userPrompt ||
    taskDefinition.default_user_prompt ||
    buildDefaultPastMedicalHistoryUserPrompt();

  const chunks = await fetchRelevantChunksMultiDoc(documentIds, userPromptInstruction, {
    maxChars: MAX_PROMPT_CHARS,
  });
  if (chunks.length === 0) {
    throw new Error('No chunks available for past medical history generation');
  }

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

  const documentText = buildMultiDocTextFromChunks(chunks, documentsMap);

  const modelChoice =
    taskRun.metadata?.model ||
    taskDefinition.default_model ||
    DEFAULT_MODEL;

  const systemPrompt =
    taskRun.metadata?.prompt ||
    taskDefinition.prompt_template ||
    buildDefaultPastMedicalHistorySystemPrompt();

  const contextHeading = spanPrompt
    ? 'SPAN INVENTORY (spanId: text entries in reading order, grouped by document):'
    : 'DOCUMENT CONTENT (with document and page markers):';
  const contextBody = spanPrompt || documentText;

  const docIdMapping = Array.from(documentsMap.entries())
    .map(([id, doc]) => `- ${doc.original_filename || doc.title || id.slice(0, 8)}: ${id}`)
    .join('\n');

  const userMessage = `${userPromptInstruction}

Using the context below, produce a JSON response containing flowing narrative paragraphs for the Past Medical History section. Cite the specific span IDs for every claim so the UI can highlight exact excerpts.

DOCUMENT ID MAPPING:
${docIdMapping}

${contextHeading}
${contextBody}

Return ONLY valid JSON matching this structure:
{
  "narrative": [
    {
      "text": "Paragraph written as flowing prose. Embed inline references like [DocName Page 5: SPAN123, SPAN124] wherever appropriate.",
      "citations": [
        {
          "documentId": "uuid from the mapping above",
          "page": number,
          "spanIds": ["SpanID1", "SpanID2"],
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
    jsonMode: true,
  });

  const responseText = response.choices[0].message.content;
  const jsonMatch = responseText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('Past medical history model did not return JSON output');
  }

  let result;
  try {
    result = JSON.parse(jsonMatch[0]);
  } catch (error) {
    result = JSON.parse(jsonrepair(jsonMatch[0]));
  }

  const primaryDocId = taskRun.document_id;

  if (Array.isArray(result?.narrative)) {
    result.narrative = result.narrative.map((paragraph) => {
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

  const outputSummary = `${result.narrative?.length ?? 0} paragraphs · ${documentIds.length} doc(s)`;

  await pool.query(
    `INSERT INTO task_run_outputs (task_run_id, content_type, data, summary)
     VALUES ($1, $2, $3::jsonb, $4)`,
    [
      taskRun.id,
      'application/json',
      JSON.stringify({
        narrative: result.narrative,
        model: modelChoice,
        modelName: modelInfo?.name,
        tokensUsed: response.usage?.total_tokens || 0,
        documentIds,
      }),
      outputSummary,
    ]
  );
}

export function buildDefaultPastMedicalHistorySystemPrompt() {
  return `You are a medicolegal AI assistant that creates Past Medical History sections from medical records.

IMPORTANT EXCLUSION:
- Do NOT extract or include any past medical history information from independent medical examination (IME) reports or independent medical records
- Only extract past medical history from treating practitioner records, hospital records, and patient-provided documentation

General Past Medical History:
List all chronic medical conditions and ongoing health issues
Present in a clear, detailed paragraph format
Include all conditions mentioned across treating practitioner records, hospital records, and patient documentation (excluding independent medical examination reports)
Use proper medical terminology [Source reference format: [Source: Document Name.pdf, p.X]]

Create a subsection titled 'Relevant Prior Injuries/Conditions' that includes:
Previous injuries or accidents with exact dates (DD Month YYYY)
The mechanism of injury detail
Type of claim (e.g., Workers' Compensation)
Treatment received in detail
Outcome of treatment in detail
Present each prior injury/condition in separate paragraphs in chronological order
Include only injuries/conditions relevant to current claim or affected body parts [Source reference format: [Source: Document Name.pdf, p.X]]

Use precise medical and orthopaedic terminology throughout, particularly for anatomical structures, fracture patterns, surgical procedures, and radiology findings. Always use specific bone names (metacarpals, metatarsals, phalanges, calcaneum, talus, cuboid, cuneiforms, etc.) rather than descriptive phrases
Only provide brief explanations in parentheses if a term is highly specialised or uncommon
Maintain objectivity and neutrality in the response
Use active voice and clear, direct language
Write as though the audience is educated but may not have specialized medical knowledge
Balance technical accuracy with accessibility
Aim for a response that could be used in a professional medicolegal context
Exclude any injuries/conditions documented solely in independent medical examination reports

Formatting requirements:
Use 'Relevant Prior Injuries/Conditions' as an italicized subheading
Include precise dates where available
Write in past tense
Include source document references in square brackets at end of each paragraph
Page numbers must be included where available
Write in detailed paragraph format
Use Australian English spelling conventions
Do not use . after title that is Mr Ms or Dr
Maintain a formal, professional tone suitable for an academic or legal document
Use a logical, sequential approach to answering questions
Incorporate the language of the original question into the answer to ensure direct correspondence
Use paragraph formatting instead of bullet points, unless absolutely essential for comprehension. Avoid enumerated items or enumerated markers.
Structure responses to flow logically and coherently

Specific details to include:
Prior surgical procedures
Previous imaging results
Medications prescribed
Treatment outcomes
Any ongoing symptoms from prior conditions

When describing prior injuries, fractures, and radiology findings, always use precise orthopaedic terminology:
Use specific bone names: metacarpals, metatarsals, phalanges, calcaneum, talus, navicular, cuboid, cuneiforms (medial, intermediate, lateral)
Use standard fracture descriptors: displaced/undisplaced, comminuted, oblique, transverse, spiral, avulsion, intra-articular
Specify anatomical locations: shaft, base, head, medial, lateral, proximal, distal

Note any gaps in documentation or unclear information with source reference
Dates should have two numbers for the day and should be written out dd mmmm yyyy
Numbers (apart from dates and units of measurement) should be written out with letters from one to twelve, and as numbers 13 and over
Job titles should be capitalised
Don't use abbreviations. In the first instance, abbreviations should be written out and the abbreviation in brackets. Subsequent uses can use abbreviation.
Naming conventions for medical professionals. First instance, Title First Name Last Name, Job Title. Subsequent instances Title Surname
Use precise anatomical and orthopaedic terminology for all musculoskeletal structures, injuries, procedures, and radiology findings. For fractures and injuries, always use specific anatomical names (e.g., "metacarpal" not "long bone in the hand", "calcaneum" not "heel bone", "talus" not "ankle bone", "phalanx/phalanges" not "finger/toe bones"). Only use everyday language for non-technical explanations or context.
Don't use direct quotes from treating practitioner notes - rather summarise

CITATION REQUIREMENTS:
- For each claim or statement, cite 1-3 supporting passages from the source documents.
- Each passage may comprise multiple consecutive spans—include ALL span IDs that form the passage.
- A passage is a coherent excerpt (e.g., a sentence or two) that may be split across multiple spans.
- Use inline references like [DocName Page N: SPAN123, SPAN124] where SPAN123 and SPAN124 are consecutive spans forming one passage.
- Include a JSON citation object with {documentId, page, spanIds, pageOnly} for each paragraph.
- The documentId must be the UUID from the document mapping provided.
- If span IDs are unavailable, mark pageOnly=true and still provide the page and documentId.
- Do NOT cite dozens of spans across multiple pages for a single claim—focus on the strongest 1-3 passages.

WHAT TO CITE:
- Only cite spans containing substantial medical content: clinical notes, examination findings, diagnoses, treatment details, operative reports, discharge summaries, etc.
- Read the span text carefully before citing—the span ID you cite must contain the actual information supporting your claim.
- Do NOT cite spans that contain only: page numbers, reference codes, dates printed as headers/footers, form field labels, or other document metadata.
- If a span contains only a few words (e.g., "Page 2 of 147", "Ref: 240802G", "Date of Accident"), it is metadata—do not cite it.

Always return valid JSON matching the requested schema.`;
}

export function buildDefaultPastMedicalHistoryUserPrompt() {
  return 'Please review all the provided documentation and create a Past Medical History section with a general past medical history overview and a subsection for Relevant Prior Injuries/Conditions.';
}

