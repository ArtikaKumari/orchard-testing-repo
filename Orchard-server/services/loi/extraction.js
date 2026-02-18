// services/loi/extraction.js
// LOI extraction orchestration: validates, calls agent, persists results

import pool from '../../config/database.js'

const AGENT_URL = process.env.AGENT_URL || 'http://orchard-agent:8001'
const MAX_LOI_PAGES = 20

/** Update the loi_extraction metadata on a document. */
async function setExtractionStatus(documentId, status, extra = {}) {
  await pool.query(
    `UPDATE documents
        SET metadata = COALESCE(metadata, '{}'::jsonb) || $1::jsonb,
            updated_at = NOW()
      WHERE id = $2`,
    [
      JSON.stringify({ loi_extraction: { status, updated_at: new Date().toISOString(), ...extra } }),
      documentId,
    ]
  )
}

/**
 * Check whether a document should trigger LOI extraction.
 *
 * Returns { shouldExtract: true } or { shouldExtract: false, reason: string }.
 */
export async function shouldExtractLOI(documentId) {
  const docResult = await pool.query(
    `SELECT d.id,
            d.matter_id,
            d.status,
            dc.code AS category_code,
            (SELECT COUNT(*)::int FROM document_images di WHERE di.document_id = d.id) AS page_count
       FROM documents d
       JOIN document_categories dc ON dc.id = d.category_id
      WHERE d.id = $1`,
    [documentId]
  )

  if (docResult.rows.length === 0) {
    return { shouldExtract: false, reason: 'document_not_found' }
  }

  const doc = docResult.rows[0]

  if (doc.category_code !== 'LOI') {
    return { shouldExtract: false, reason: 'not_loi_category' }
  }

  if (doc.status !== 'ragorch-complete') {
    return { shouldExtract: false, reason: 'not_processed' }
  }

  if (doc.page_count > MAX_LOI_PAGES) {
    // Flag the document as too large for LOI extraction
    await pool.query(
      `UPDATE documents
          SET metadata = COALESCE(metadata, '{}'::jsonb) || $1::jsonb,
              updated_at = NOW()
        WHERE id = $2`,
      [
        JSON.stringify({
          loi_extraction: {
            skipped: true,
            reason: 'exceeds_page_limit',
            page_count: doc.page_count,
            max_pages: MAX_LOI_PAGES,
            checked_at: new Date().toISOString(),
          },
        }),
        documentId,
      ]
    )
    return {
      shouldExtract: false,
      reason: 'exceeds_page_limit',
      pageCount: doc.page_count,
    }
  }

  return { shouldExtract: true, matterId: doc.matter_id }
}

/**
 * Run LOI extraction for a document.
 *
 * 1. Calls agent /extract-loi endpoint
 * 2. Sets document as canonical LOI on the matter
 * 3. Gets or creates a report with the inferred template
 * 4. Populates report field values (with conflict detection)
 * 5. Stores raw extraction in matter.metadata.loi_extraction
 */
export async function extractLOI(documentId) {
  // Get document + matter info
  const docResult = await pool.query(
    `SELECT d.id,
            d.matter_id,
            d.title,
            d.original_filename,
            m.canonical_loi_document_id
       FROM documents d
       JOIN matters m ON m.id = d.matter_id
      WHERE d.id = $1`,
    [documentId]
  )

  if (docResult.rows.length === 0) {
    throw new Error(`Document ${documentId} not found`)
  }

  const doc = docResult.rows[0]
  const matterId = doc.matter_id

  console.log(`[LOI] Starting extraction for document ${documentId} (matter ${matterId})`)

  // Mark extraction as in-progress
  await setExtractionStatus(documentId, 'extracting')

  try {
    return await _runExtraction(documentId, doc, matterId)
  } catch (error) {
    await setExtractionStatus(documentId, 'failed', { error: error.message })
    throw error
  }
}

async function _runExtraction(documentId, doc, matterId) {
  // 1. Call agent
  const agentResponse = await fetch(`${AGENT_URL}/extract-loi`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document_id: documentId }),
  })

  if (!agentResponse.ok) {
    const errorText = await agentResponse.text()
    throw new Error(`Agent extraction failed: ${agentResponse.status} ${errorText}`)
  }

  const { extraction, field_map: fieldMap } = await agentResponse.json()

  console.log(
    `[LOI] Extraction complete: ${extraction.claimant?.first_name} ${extraction.claimant?.last_name}, ` +
    `template=${extraction.recommended_template}, ${extraction.questions?.length || 0} questions, ` +
    `${extraction.index_to_brief?.length || 0} brief items`
  )

  // 2. Set canonical LOI
  await setCanonicalLOI(matterId, documentId)

  // 3. Update date_of_instruction on matter if extracted
  if (extraction.date_of_loi) {
    await pool.query(
      `UPDATE matters SET date_of_instruction = $1, updated_at = NOW() WHERE id = $2`,
      [extraction.date_of_loi, matterId]
    )
  }

  // 4. Get or create report
  const reportId = await getOrCreateReport(matterId, extraction.recommended_template)

  // 5. Populate field values
  if (reportId && fieldMap && Object.keys(fieldMap).length > 0) {
    await applyFieldValues(reportId, fieldMap)
  }

  // 6. Store raw extraction in matter metadata
  await pool.query(
    `UPDATE matters
        SET metadata = COALESCE(metadata, '{}'::jsonb) || $1::jsonb,
            updated_at = NOW()
      WHERE id = $2`,
    [
      JSON.stringify({
        loi_extraction: {
          extracted_at: new Date().toISOString(),
          document_id: documentId,
          document_title: doc.title || doc.original_filename,
          data: extraction,
        },
      }),
      matterId,
    ]
  )

  // 7. Mark extraction complete on document
  await setExtractionStatus(documentId, 'complete', {
    extracted_at: new Date().toISOString(),
    report_id: reportId,
    template: extraction.recommended_template,
  })

  console.log(`[LOI] Extraction persisted for document ${documentId}, report ${reportId}`)

  return {
    reportId,
    extraction,
    fieldMap,
  }
}

/**
 * Set the canonical LOI document for a matter.
 */
export async function setCanonicalLOI(matterId, documentId) {
  await pool.query(
    `UPDATE matters
        SET canonical_loi_document_id = $1,
            updated_at = NOW()
      WHERE id = $2`,
    [documentId, matterId]
  )
  console.log(`[LOI] Set canonical LOI for matter ${matterId} to document ${documentId}`)
}

/**
 * Get or create a report for the matter.
 *
 * If no report exists, creates one with the recommended template.
 * If a report exists, checks if template matches and flags mismatch.
 */
async function getOrCreateReport(matterId, recommendedTemplate) {
  const template = recommendedTemplate || 'mlr-ime'

  // Check for existing report
  const existing = await pool.query(
    `SELECT id, template_code AS "templateCode" FROM reports WHERE matter_id = $1 LIMIT 1`,
    [matterId]
  )

  if (existing.rows.length > 0) {
    const report = existing.rows[0]

    // Flag template mismatch if different
    if (report.templateCode !== template) {
      await pool.query(
        `UPDATE reports
            SET metadata = COALESCE(metadata, '{}'::jsonb) || $1::jsonb,
                updated_at = NOW()
          WHERE id = $2`,
        [
          JSON.stringify({
            loi_template_recommendation: template,
            loi_template_mismatch: true,
          }),
          report.id,
        ]
      )
      console.log(
        `[LOI] Template mismatch: report uses ${report.templateCode}, LOI recommends ${template}`
      )
    }

    return report.id
  }

  // Create new report with recommended template
  // Get matter title for report name
  const matterResult = await pool.query(
    `SELECT title FROM matters WHERE id = $1`,
    [matterId]
  )
  const matterTitle = matterResult.rows[0]?.title || 'Report'

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const reportResult = await client.query(
      `INSERT INTO reports (matter_id, title, template_code)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [matterId, matterTitle, template]
    )

    const reportId = reportResult.rows[0].id

    // Create sections from template
    const templateResult = await client.query(
      'SELECT default_sections FROM report_templates WHERE code = $1',
      [template]
    )

    if (templateResult.rows.length > 0 && templateResult.rows[0].default_sections) {
      const sections = templateResult.rows[0].default_sections
      for (const section of sections) {
        await client.query(
          `INSERT INTO report_sections (report_id, code, display_name, display_order)
           VALUES ($1, $2, $3, $4)`,
          [reportId, section.code, section.display_name, section.display_order]
        )
      }
    }

    // Note: the trigger_create_field_values trigger auto-creates field value rows

    await client.query('COMMIT')
    console.log(`[LOI] Created report ${reportId} with template ${template}`)
    return reportId
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

/**
 * Apply extracted field values to a report.
 *
 * For each field:
 * - If no existing value, write with source='loi'
 * - If existing value with source='loi', overwrite (re-extraction)
 * - If existing value with source='manual', set conflict_flag=true (don't overwrite)
 */
async function applyFieldValues(reportId, fieldMap) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    let applied = 0
    let conflicts = 0

    for (const [fieldCode, value] of Object.entries(fieldMap)) {
      // Check existing value
      const existing = await client.query(
        `SELECT id, value, source FROM report_field_values
          WHERE report_id = $1 AND field_code = $2`,
        [reportId, fieldCode]
      )

      if (existing.rows.length === 0) {
        // Field row doesn't exist (maybe custom field not in template) — insert
        await client.query(
          `INSERT INTO report_field_values (report_id, field_code, value, source)
           VALUES ($1, $2, $3, 'loi')`,
          [reportId, fieldCode, value]
        )
        applied++
      } else {
        const row = existing.rows[0]

        if (!row.value || row.source === 'loi') {
          // Empty or previously LOI-sourced — overwrite
          // Archive existing non-null value first
          if (row.value) {
            await client.query(
              `INSERT INTO report_field_versions (report_id, field_code, value, source, source_metadata)
               SELECT report_id, field_code, value, source, source_metadata
                 FROM report_field_values
                WHERE id = $1 AND value IS NOT NULL`,
              [row.id]
            )
          }

          await client.query(
            `UPDATE report_field_values
                SET value = $1, source = 'loi', conflict_flag = false, updated_at = NOW()
              WHERE id = $2`,
            [value, row.id]
          )
          applied++
        } else {
          // Manual or other source with existing value — flag conflict
          await client.query(
            `UPDATE report_field_values
                SET conflict_flag = true, updated_at = NOW()
              WHERE id = $1`,
            [row.id]
          )
          conflicts++
        }
      }
    }

    await client.query('COMMIT')
    console.log(`[LOI] Applied ${applied} fields, ${conflicts} conflicts for report ${reportId}`)
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
