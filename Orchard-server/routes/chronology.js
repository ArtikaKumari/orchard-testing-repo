// routes/chronology.js
// Medical chronology generation endpoint

import express from 'express';
import { jsonrepair } from 'jsonrepair';
import { chatCompletion } from '../services/openrouter/client.js';
import { getModelById } from '../config/chronology-models.js';
import pool from '../config/database.js';

const router = express.Router();

/**
 * Generate medical chronology for a document
 * POST /api/chronology
 */
router.post('/', async (req, res, next) => {
  try {
    const { documentId, model, customPrompt } = req.body;

    if (!documentId) {
      return res.status(400).json({ error: 'documentId is required' });
    }

    if (!model) {
      return res.status(400).json({ error: 'model is required' });
    }

    console.log(`\n📋 Generating chronology for document ${documentId} with model ${model}`);

    // Verify document exists and is processed
    const docResult = await pool.query(
      'SELECT * FROM documents WHERE id = $1',
      [documentId]
    );

    if (docResult.rows.length === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const document = docResult.rows[0];

    const completedStatuses = ['ragorch-complete'];
    if (!completedStatuses.includes(document.status)) {
      return res.status(400).json({ 
        error: 'Document processing not completed',
        status: document.status
      });
    }

    // Fetch all chunks in order
    const chunksResult = await pool.query(
      `SELECT chunk_index, text, provenance
       FROM document_chunks
       WHERE document_id = $1
       ORDER BY chunk_index ASC`,
      [documentId]
    );

    if (chunksResult.rows.length === 0) {
      return res.status(400).json({ error: 'No content found for document' });
    }

    // Build comprehensive document text with page markers
    const documentText = chunksResult.rows.map(chunk => {
      const pages = chunk.provenance?.pages || [];
      const pagePrefix = pages.length > 0 ? `[PAGE ${pages[0]}]` : '';
      return `${pagePrefix}\n${chunk.text}`;
    }).join('\n\n---\n\n');

    // Build chronology prompt
    const systemPrompt = customPrompt || buildChronologyPrompt();

    const userPrompt = `You are analyzing a set of medicolegal documents. Using the document content below, produce a JSON chronology with two sections: an ordered timeline of events and a narrative summary. Every single medical claim must reference the exact page and quote that supports it so we can highlight it inside the PDF viewer.

DOCUMENT CONTENT (with page markers):
${documentText}

Return ONLY valid JSON matching this structure:
{
  "events": [
    {
      "date": "YYYY-MM-DD or best approximation",
      "type": "diagnosis|treatment|test|consultation|surgery|imaging|other",
      "description": "Concise description of the medical event",
      "provider": "Provider name or empty string",
      "citation": {
        "page": number,
        "quote": "Exact text copied from that page (<= 240 chars)"
      }
    }
  ],
  "narrative": [
    {
      "text": "Paragraph written as flowing prose. Embed inline citations like [Page 5: \\"exact quote\\"] inside the paragraph wherever appropriate.",
      "citations": [
        {
          "page": number,
          "quote": "Exact supporting text"
        }
      ]
    }
  ]
}

Requirements:
- Events must be strictly chronological and include key musculoskeletal/medical milestones, imaging, surgeries, specialist reviews, treatment plan changes, and notable symptom changes.
- Narrative paragraphs should read as a continuous story (not bullet points) and must embed square-bracket citations directly in the paragraph text.
- Page numbers must match the markers supplied in DOCUMENT CONTENT, and quotes must be verbatim snippets so that the UI can highlight them.
- Do not invent names or data not present in the documents.`;

    const startTime = Date.now();

    // Call OpenRouter with selected model
    const modelInfo = getModelById(model);
    console.log(`  Using model: ${modelInfo?.name || model}`);

    const response = await chatCompletion({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ],
      temperature: 0.1, // Keep quotes as verbatim as possible
      maxTokens: 4000
    });

    const responseText = response.choices[0].message.content;
    
    // Parse JSON from response (handle cases where model adds extra text)
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('No JSON found in model response');
    }

    let chronology;
    try {
      chronology = JSON.parse(jsonMatch[0]);
    } catch (parseErr) {
      console.warn('Chronology JSON parse failed, attempting repair:', parseErr.message);
      chronology = JSON.parse(jsonrepair(jsonMatch[0]));
    }

    if (Array.isArray(chronology?.events)) {
      chronology.events = chronology.events.map(event => ({
        ...event,
        page: event.page ?? event?.citation?.page ?? null
      }));
    }

    const processingTime = (Date.now() - startTime) / 1000;

    console.log(`✓ Chronology generated in ${processingTime.toFixed(2)}s`);
    console.log(`  Events: ${chronology.events?.length || 0}`);
    console.log(`  Narrative paragraphs: ${chronology.narrative?.length || 0}`);

    res.json({
      chronology,
      model,
      modelInfo: modelInfo?.name,
      tokensUsed: response.usage?.total_tokens || 0,
      processingTime
    });

  } catch (error) {
    console.error('Chronology generation error:', error);
    res.status(500).json({
      error: 'Chronology generation failed. Please try again.',
      details: error.message
    });
  }
});

/**
 * Build default chronology prompt
 */
function buildChronologyPrompt() {
  return `You are a medicolegal AI assistant that creates detailed chronological summaries of musculoskeletal medical records.

Core duties:
1. Read every page marker and extract medically significant events (diagnoses, treatments, surgeries, imaging, consultations, plan changes, key symptoms).
2. Organize events chronologically with clear prose descriptions.
3. Produce a narrative under the heading "INITIAL AND SUBSEQUENT TREATMENT" that reads like flowing paragraphs rather than bullets. The opening paragraph should summarize immediate post-incident care (transport, triage, imaging, acute findings).

Critical requirements:
- Never invent names or data. Use only names found in the source.
- Focus on injuries/treatment relevant to the case. Skip admin noise and routine vitals unless they materially change care.
- When referencing imaging, include only the key findings.
- Every claim must cite the exact supporting text using [Page N: "exact quote"] format inline and also include a JSON citation object with {page, quote}. Quotes must be verbatim snippets (≤240 characters) so the UI can highlight them.
- If information spans two pages, cite the primary page where the quote appears.
- Use ISO dates when possible; otherwise describe the timeframe ("Early March 2024").
- Keep tone factual and professional.

Always return valid JSON matching the requested schema.`;
}

export default router;
