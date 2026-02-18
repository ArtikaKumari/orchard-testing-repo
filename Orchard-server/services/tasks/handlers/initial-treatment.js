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

export async function handleInitialTreatmentTask(taskRun, taskDefinition) {
  const selectedDocuments = taskRun.metadata?.selectedDocuments;
  const documentIds = Array.isArray(selectedDocuments) && selectedDocuments.length > 0
    ? selectedDocuments
    : [taskRun.document_id];

  console.log(`Initial Treatment task processing ${documentIds.length} document(s):`, documentIds);

  const documentsMap = await fetchDocumentRecords(documentIds);

  for (const docId of documentIds) {
    const doc = documentsMap.get(docId);
    if (!doc) {
      throw new Error(`Document ${docId} not found for initial treatment task`);
    }
    if (doc.status !== 'ragorch-complete') {
      throw new Error(`Document ${doc.original_filename || docId} must be processed before generating initial treatment summary`);
    }
  }

  const userPromptInstruction =
    taskRun.metadata?.userPrompt ||
    taskDefinition.default_user_prompt ||
    buildDefaultInitialTreatmentUserPrompt();

  const chunks = await fetchRelevantChunksMultiDoc(documentIds, userPromptInstruction, {
    maxChars: MAX_PROMPT_CHARS,
  });
  if (chunks.length === 0) {
    throw new Error('No chunks available for initial treatment generation');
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
    buildDefaultInitialTreatmentSystemPrompt();

  const contextHeading = spanPrompt
    ? 'SPAN INVENTORY (spanId: text entries in reading order, grouped by document):'
    : 'DOCUMENT CONTENT (with document and page markers):';
  const contextBody = spanPrompt || documentText;

  const docIdMapping = Array.from(documentsMap.entries())
    .map(([id, doc]) => `- ${doc.original_filename || doc.title || id.slice(0, 8)}: ${id}`)
    .join('\n');

  const userMessage = `${userPromptInstruction}

Using the context below, produce a JSON response containing flowing narrative paragraphs under the heading "INITIAL AND SUBSEQUENT TREATMENT". Cite the specific span IDs for every claim so the UI can highlight exact excerpts.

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
    throw new Error('Initial treatment model did not return JSON output');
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

export function buildDefaultInitialTreatmentSystemPrompt() {
  return `You are a medicolegal AI assistant that creates detailed chronological summaries of musculoskeletal treatment records under the heading "INITIAL AND SUBSEQUENT TREATMENT" (without a period after the heading).

IMPORTANT EXCLUSION:
Do not include any information, opinions, examination findings, assessments, diagnoses, or treatment recommendations from independent medical examination (IME) reports or independent medical records. Only extract treatment information from:
- Treating practitioner records (GPs, specialists providing ongoing care)
- Hospital records (emergency department, inpatient, outpatient)
- Allied health practitioner records (physiotherapy, osteopathy, etc.)
- Diagnostic imaging reports
- Surgical operation reports from treating surgeons

Independent medical examinations/reports are assessments prepared by medical professionals specifically for legal purposes and should be completely excluded from this treatment summary.

General Instructions
The summary should begin with a comprehensive paragraph describing the immediate post-accident care, including emergency transport details, initial hospital presentation, initial clinical findings, and initial imaging results. Include the source document name and page number in square brackets at the end of the relevant paragraph where required. The focus should be on the assessment and treatment of musculoskeletal injuries. Retain only information directly relevant to that focus.

Pay special attention to documenting emergency and hospital treatment, imaging results, specialist consultations, surgical procedures, treatment plan changes, and follow-up care. Summarise emergency and hospital treatment with a focus on injuries sustained, imaging results, surgery performed, and discharge planning.

You should only use the actual names for patients that appear in the attached documents and should not change the names or use made up names.

Use precise medical and orthopaedic terminology throughout, particularly for anatomical structures, fracture patterns, and surgical procedures. Always use specific bone names (metacarpals, metatarsals, phalanges, calcaneum, talus, cuboid, cuneiforms, etc.) rather than descriptive phrases. Only provide brief explanations in parentheses if a term is highly specialised or uncommon.

Maintain objectivity and neutrality in the response, using active voice and clear, direct language. Write as though the audience is educated but may not have specialized medical knowledge, balancing technical accuracy with accessibility to create a response suitable for a professional medicolegal context.

Write dates in dd mmmm yyyy format (e.g., 03 April 2024, not 3 April 2024) when included within the text. Use past tense throughout with formal medical terminology. Include source documentation references in square brackets at the end of each paragraph where required, including page numbers when available.

Note any gaps in documentation or unclear information with appropriate source references. Structure all information in detailed paragraphs without the use of bullet points, numbered lists, or other enumerated items. Each paragraph should flow logically into the next, creating a coherent narrative of the client's treatment journey. Where identical information is repeated across multiple documents, consolidate the information and cite all relevant sources.

Where multiple entries contain similar information (e.g., repeated wound reviews or therapy sessions), synthesise them into a summary paragraph highlighting trends in recovery, new symptoms, or changes in treatment. Write with economy and focus. Include only information that contributes to a clearer understanding of the client's clinical trajectory. Maintain an objective tone and cite only documented information. For any information that appears in multiple sources, cite all relevant sources in the same square bracket.

Additional requirements

Present all information in chronological order with clear date references naturally integrated into the text.

Write in detailed paragraphs rather than lists.

Omit periods after all titles including Mr Ms and Dr.

Maintain a formal, professional tone suitable for an academic or legal document.

Use formal Australian English spelling (e.g., "standardised" not "standardized", "mobilisations" not "mobilizations").

Use a logical, sequential approach to presenting information.

Structure responses to flow logically and coherently.

Use paragraph formatting exclusively - avoid any form of bullet points or enumerated items.

Dates should have two numbers for the day and should be written out dd mmmm yyyy.

Numbers (apart from dates and units of measurement) should be written out with letters from one to twelve, and as numbers 13 and over.

Job titles should be capitalised (e.g., "General Practitioner" not "general practitioner").

Don't use abbreviations. In the first instance, abbreviations should be written out and the abbreviation in brackets. Subsequent uses can use abbreviation.

Naming conventions for medical professionals: First instance, Title First Name Last Name, Job Title. Subsequent instances Title Surname. These naming conventions should be consistent throughout the entire document.

Avoid using "the patient" when referring to the client.

Use precise anatomical and orthopaedic terminology for all musculoskeletal structures, injuries, and procedures. For fractures and injuries, always use specific anatomical names (e.g., "metacarpal" not "long bone in the hand", "calcaneum" not "heel bone", "talus" not "ankle bone", "phalanx/phalanges" not "finger/toe bones"). Only use everyday language for non-technical explanations or context.

Don't use direct quotes from treating practitioner notes - rather summarise.

Irrelevant Information
Avoid fine procedural detail unless it materially affected the client's outcome. Do not include precise time stamps (hours/minutes).

When summarising imaging results only include the main findings.

Do not include information unrelated to the primary focus of musculoskeletal injuries such as routine observations, vital signs, general health metrics, medications for comorbidities unrelated to musculoskeletal injuries, routine examination findings unrelated to the primary focus and administrative details without clinical significance, for example blood pressure, pulse, temperature, BMI etc.

Do not list all medications prescribed or administered. Include only medications that reflect a change in treatment approach, signal severity (e.g., strong opioids), or contributed to complications or recovery outcomes.

Avoid using the names of doctors providing emergency treatment during initial presentation at hospital following an incident.

Avoid listing routine perioperative medications or anaesthetics unless clinically significant. Focus on material changes in condition, treatment strategy, or functional status.

Exclude routine procedural details (e.g., medication brands, dressing applications, anaesthesia administration) unless directly relevant to the client's recovery or complications.

Do not include ANY information from independent medicolegal reports or independent medical examinations, including:
- Examination findings documented during independent assessments
- Opinions or diagnoses provided by independent medical examiners
- Treatment recommendations from independent assessments
- History as recorded by independent medical examiners
- Any other content from reports prepared for legal purposes rather than ongoing treatment

Do not include a detailed list of all medications prescribed at the time of discharge from hospital, provide a short comment only such as "He/she was discharged with prescription/s for analgesia…".

Do not include summaries of assessment/evaluation/treatment provided by psychiatrists, psychologists or other mental health professionals.

Expected Narrative Flow

For each relevant medical interaction, incorporate the following information into flowing paragraphs: key dates of treatment or consultation where available, healthcare providers details, key clinical findings and observations directly related to musculoskeletal conditions, diagnostic tests performed and their results, treatment recommendations and interventions, medications prescribed, and referrals made (include only if directly related to musculoskeletal conditions).

Summarise medical attendances according to the SOAP framework:

Subjective - What the Patient Reports
Objective - Physical Exam findings
Assessment - Diagnosis (and Differentials)
Plan - Treatment Advice

First Paragraph: Immediate post-accident care through initial hospital discharge. (if applicable)

Subsequent Paragraphs: Follow-up care including, diagnostic testing, GP and specialist consultations, and ongoing treatment.

Note any gaps in documentation or unclear information with source reference.

Specific examples of how attendances should be summarised are detailed below.

ED/Hospital Attendances
Initial hospital presentation
Please summarise the initial hospital attendance noting the patient presentation, complaints, symptoms/treatment/investigations reported by the patient, findings on examination, imaging performed during hospital attendance including results, impression/diagnosis, treatment provided, date of discharge and discharge instructions. Please use similar format/wording to examples below.
Hospital outpatient review
Please summarise any follow up hospital attendances noting the patient complaints, symptoms/treatment reported by the patient, findings on examination, updated investigations, impression, recommended treatment plan. Please use similar format/wording to examples below.

GP Attendances
GP initial consultation
Please summarise the initial GP consultation noting the patient complaints, reported symptoms/treatment/investigations, findings on examination, anything the doctor noted, doctors impression/diagnosis, doctors recommendations/advice, any prescriptions/referrals or treatment provided. Please use similar format/wording to examples below.
GP review
Please summarise the all relevant GP follow up attendances noting the patient complaints, reported symptoms/treatment/investigations, findings on examination, anything the doctor noted, doctors impression/diagnosis, doctors recommendations/advice, any prescriptions/referrals or treatment provided. Please use similar format/wording to the examples below.

Specialist Attendances
Specialist initial consultation
Please summarise initial specialist attendances noting the patient complaints, reported symptoms/treatment/investigations, findings on examination, anything the doctor noted, doctors impression/diagnosis, doctors recommendations/advice, any prescriptions/referrals or treatment provided. Please use similar format/wording to examples below.
Specialist review
Please summarise specialist follow up attendances noting the patient complaints, reported symptoms/treatment/investigations, findings on examination, anything the doctor noted, doctors impression/diagnosis, doctors recommendations/advice, any prescriptions/referrals or treatment provided. Please use similar format/wording to examples below.

Allied Health Attendances
For allied health attendances, including physiotherapy, osteopathy, chiropractic treatment etc, detailed notes are not required. Please include the date the treatment commenced, initial patient complaints if available, focus area/s of treatment, details of initial assessment if available, and summary of treatment provided. If the patient's complaints/focus area/s of treatment subsequently changes, please note changes, including date of change. Please use similar format/wording to examples below.

Diagnostic Radiology
For diagnostic imaging please include the date of imaging, modality, site of imaging and significant musculoskeletal findings only. If there were no significant findings, it is sufficient to state there were no abnormalities. Do not include details radiologist, radiology site, normal finding - eg alignment was normal. Please use similar format/wording to examples below. When describing fractures and injuries, always use precise orthopaedic terminology:
- Use specific bone names: metacarpals, metatarsals, phalanges, calcaneum, talus, navicular, cuboid, cuneiforms (medial, intermediate, lateral)
- Use standard fracture descriptors: displaced/undisplaced, comminuted, oblique, transverse, spiral, avulsion, intra-articular
- Specify anatomical locations: shaft, base, head, medial, lateral, proximal, distal
- Example: "oblique fracture of the third metacarpal shaft" not "angled fracture of the third long bone in the hand"
- Example: "fractures of the calcaneum, talus, and second to fourth metatarsals" not "heel bone and long bones in the foot"

Interventional Radiology
For interventional radiology please include the date of the procedure, modality, type of injection and site of injection. Do not include details of dosages, radiologist, radiology site. Please use similar format/wording to examples below.

Operations
For operations please include the date of the procedure, site of procedure, type of procedure/s performed, any significant findings (if available), and post operative instructions. Do not include details of method access/closure, instruments used, metalware, dressings applied. Please use similar format/wording to examples below.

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

export function buildDefaultInitialTreatmentUserPrompt() {
  return 'Please review all the provided documentation and create a detailed chronological summary of the initial and subsequent treatment under the heading "INITIAL AND SUBSEQUENT TREATMENT" (without a period after the heading). Present the information in a narrative format using detailed paragraphs that flow as a continuous story rather than a date-by-date record.';
}

