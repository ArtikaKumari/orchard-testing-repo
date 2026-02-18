// routes/reports.js
// Reports, templates, and sections CRUD

import express from 'express'
import pool from '../config/database.js'

const router = express.Router()

// =============================================================================
// TEMPLATES
// =============================================================================

// GET /reports/templates - List all report templates
router.get('/templates', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id,
              code,
              display_name AS "displayName",
              description,
              default_sections AS "defaultSections",
              created_at AS "createdAt"
         FROM report_templates
        ORDER BY display_name ASC`
    )
    res.json({ templates: result.rows })
  } catch (error) {
    next(error)
  }
})

// GET /reports/templates/:code - Get a specific template
router.get('/templates/:code', async (req, res, next) => {
  try {
    const { code } = req.params
    const result = await pool.query(
      `SELECT id,
              code,
              display_name AS "displayName",
              description,
              default_sections AS "defaultSections",
              created_at AS "createdAt"
         FROM report_templates
        WHERE code = $1`,
      [code]
    )
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Template not found' })
    }
    res.json(result.rows[0])
  } catch (error) {
    next(error)
  }
})

// POST /reports/templates - Create a new template
router.post('/templates', async (req, res, next) => {
  try {
    const { code, displayName, description, defaultSections } = req.body

    if (!code || !displayName) {
      return res.status(400).json({ error: 'code and displayName are required' })
    }

    const result = await pool.query(
      `INSERT INTO report_templates (code, display_name, description, default_sections)
       VALUES ($1, $2, $3, $4::jsonb)
       RETURNING id,
                 code,
                 display_name AS "displayName",
                 description,
                 default_sections AS "defaultSections",
                 created_at AS "createdAt"`,
      [code, displayName, description || null, JSON.stringify(defaultSections || [])]
    )
    res.status(201).json(result.rows[0])
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'Template code already exists' })
    }
    next(error)
  }
})

// PATCH /reports/templates/:code - Update a template
router.patch('/templates/:code', async (req, res, next) => {
  try {
    const { code } = req.params
    const { displayName, description, defaultSections } = req.body

    const updates = []
    const values = []
    let paramIndex = 1

    if (displayName !== undefined) {
      updates.push(`display_name = $${paramIndex}`)
      values.push(displayName)
      paramIndex++
    }

    if (description !== undefined) {
      updates.push(`description = $${paramIndex}`)
      values.push(description)
      paramIndex++
    }

    if (defaultSections !== undefined) {
      updates.push(`default_sections = $${paramIndex}::jsonb`)
      values.push(JSON.stringify(defaultSections))
      paramIndex++
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No updates provided' })
    }

    updates.push('updated_at = NOW()')
    values.push(code)

    const result = await pool.query(
      `UPDATE report_templates
          SET ${updates.join(', ')}
        WHERE code = $${paramIndex}
        RETURNING id,
                  code,
                  display_name AS "displayName",
                  description,
                  default_sections AS "defaultSections",
                  created_at AS "createdAt"`,
      values
    )

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Template not found' })
    }

    res.json(result.rows[0])
  } catch (error) {
    next(error)
  }
})

// DELETE /reports/templates/:code - Delete a template
router.delete('/templates/:code', async (req, res, next) => {
  try {
    const { code } = req.params

    // Don't allow deleting the default template
    if (code === 'medicolegal-standard') {
      return res.status(400).json({ error: 'Cannot delete the default template' })
    }

    const client = await pool.connect()
    try {
      await client.query('BEGIN')

      // Check for reports using this template
      const reportsCheck = await client.query(
        'SELECT COUNT(*) as count FROM reports WHERE template_code = $1',
        [code]
      )
      if (parseInt(reportsCheck.rows[0].count) > 0) {
        await client.query('ROLLBACK')
        return res.status(400).json({
          error: `Cannot delete template in use by ${reportsCheck.rows[0].count} report(s)`
        })
      }

      // Delete field definitions for this template
      await client.query(
        'DELETE FROM template_field_definitions WHERE template_code = $1',
        [code]
      )

      // Delete the template
      const result = await client.query(
        'DELETE FROM report_templates WHERE code = $1 RETURNING id',
        [code]
      )

      if (result.rows.length === 0) {
        await client.query('ROLLBACK')
        return res.status(404).json({ error: 'Template not found' })
      }

      await client.query('COMMIT')
      res.status(204).send()
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  } catch (error) {
    next(error)
  }
})

// POST /reports/templates/:code/clone - Clone a template
router.post('/templates/:code/clone', async (req, res, next) => {
  try {
    const { code } = req.params
    const { newCode, newDisplayName } = req.body

    if (!newCode || !newDisplayName) {
      return res.status(400).json({ error: 'newCode and newDisplayName are required' })
    }

    const client = await pool.connect()
    try {
      await client.query('BEGIN')

      // Get source template
      const source = await client.query(
        'SELECT * FROM report_templates WHERE code = $1',
        [code]
      )
      if (source.rows.length === 0) {
        await client.query('ROLLBACK')
        return res.status(404).json({ error: 'Source template not found' })
      }

      const src = source.rows[0]

      // Create new template
      const newTemplate = await client.query(
        `INSERT INTO report_templates (code, display_name, description, default_sections)
         VALUES ($1, $2, $3, $4)
         RETURNING id,
                   code,
                   display_name AS "displayName",
                   description,
                   default_sections AS "defaultSections",
                   created_at AS "createdAt"`,
        [newCode, newDisplayName, src.description, src.default_sections]
      )

      // Clone field definitions
      await client.query(
        `INSERT INTO template_field_definitions
           (template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata)
         SELECT $1, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata
           FROM template_field_definitions
          WHERE template_code = $2`,
        [newCode, code]
      )

      await client.query('COMMIT')
      res.status(201).json(newTemplate.rows[0])
    } catch (error) {
      await client.query('ROLLBACK')
      if (error.code === '23505') {
        return res.status(409).json({ error: 'Template code already exists' })
      }
      throw error
    } finally {
      client.release()
    }
  } catch (error) {
    next(error)
  }
})

// =============================================================================
// REPORTS
// =============================================================================

// GET /reports/matter/:matterId - List reports for a matter
router.get('/matter/:matterId', async (req, res, next) => {
  try {
    const { matterId } = req.params
    const result = await pool.query(
      `SELECT r.id,
              r.matter_id AS "matterId",
              r.title,
              r.template_code AS "templateCode",
              r.status,
              r.metadata,
              r.created_at AS "createdAt",
              r.updated_at AS "updatedAt",
              (SELECT COUNT(*) FROM report_sections rs WHERE rs.report_id = r.id) AS "sectionCount"
         FROM reports r
        WHERE r.matter_id = $1
        ORDER BY r.created_at DESC`,
      [matterId]
    )
    res.json({ reports: result.rows })
  } catch (error) {
    next(error)
  }
})

// GET /reports/:reportId - Get a specific report with sections
router.get('/:reportId', async (req, res, next) => {
  try {
    const { reportId } = req.params
    
    // Get report
    const reportResult = await pool.query(
      `SELECT id,
              matter_id AS "matterId",
              title,
              template_code AS "templateCode",
              status,
              metadata,
              created_at AS "createdAt",
              updated_at AS "updatedAt"
         FROM reports
        WHERE id = $1`,
      [reportId]
    )
    
    if (reportResult.rows.length === 0) {
      return res.status(404).json({ error: 'Report not found' })
    }
    
    const report = reportResult.rows[0]

    // Get template's section codes so we only show sections belonging to current template
    let templateSectionCodes = null
    if (report.templateCode) {
      const templateResult = await pool.query(
        'SELECT default_sections FROM report_templates WHERE code = $1',
        [report.templateCode]
      )
      if (templateResult.rows.length > 0 && templateResult.rows[0].default_sections) {
        templateSectionCodes = new Set(templateResult.rows[0].default_sections.map(s => s.code))
      }
    }

    // Get sections with fact counts, filtered to current template
    const sectionsResult = await pool.query(
      `SELECT rs.id,
              rs.report_id AS "reportId",
              rs.code,
              rs.display_name AS "displayName",
              rs.display_order AS "displayOrder",
              rs.prose,
              rs.prose_generated_at AS "proseGeneratedAt",
              rs.metadata,
              rs.created_at AS "createdAt",
              (SELECT COUNT(*) FROM fact_section_assignments fsa WHERE fsa.section_id = rs.id) AS "factCount"
         FROM report_sections rs
        WHERE rs.report_id = $1
        ORDER BY rs.display_order ASC`,
      [reportId]
    )

    const sections = templateSectionCodes
      ? sectionsResult.rows.filter(s => templateSectionCodes.has(s.code))
      : sectionsResult.rows

    res.json({
      ...report,
      sections
    })
  } catch (error) {
    next(error)
  }
})

// POST /reports - Create a new report
router.post('/', async (req, res, next) => {
  try {
    const { matterId, title, templateCode } = req.body
    
    if (!matterId || !title) {
      return res.status(400).json({ error: 'matterId and title are required' })
    }
    
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      
      // Create report
      const reportResult = await client.query(
        `INSERT INTO reports (matter_id, title, template_code)
         VALUES ($1, $2, $3)
         RETURNING id,
                   matter_id AS "matterId",
                   title,
                   template_code AS "templateCode",
                   status,
                   created_at AS "createdAt"`,
        [matterId, title, templateCode || null]
      )
      
      const report = reportResult.rows[0]
      
      // If template specified, create sections from template
      if (templateCode) {
        const templateResult = await client.query(
          'SELECT default_sections FROM report_templates WHERE code = $1',
          [templateCode]
        )
        
        if (templateResult.rows.length > 0 && templateResult.rows[0].default_sections) {
          const sections = templateResult.rows[0].default_sections
          for (const section of sections) {
            await client.query(
              `INSERT INTO report_sections (report_id, code, display_name, display_order)
               VALUES ($1, $2, $3, $4)`,
              [report.id, section.code, section.display_name, section.display_order]
            )
          }
        }
      }
      
      await client.query('COMMIT')
      res.status(201).json(report)
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  } catch (error) {
    next(error)
  }
})

// PATCH /reports/:reportId - Update a report
// When templateCode changes, merges sections and field values from the new template
router.patch('/:reportId', async (req, res, next) => {
  try {
    const { reportId } = req.params
    const { title, status, templateCode } = req.body

    const updates = []
    const values = []
    let paramIndex = 1

    if (title !== undefined) {
      updates.push(`title = $${paramIndex}`)
      values.push(title)
      paramIndex++
    }

    if (status !== undefined) {
      updates.push(`status = $${paramIndex}`)
      values.push(status)
      paramIndex++
    }

    if (templateCode !== undefined) {
      updates.push(`template_code = $${paramIndex}`)
      values.push(templateCode)
      paramIndex++
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No updates provided' })
    }

    const client = await pool.connect()
    try {
      await client.query('BEGIN')

      updates.push('updated_at = NOW()')
      values.push(reportId)

      const result = await client.query(
        `UPDATE reports
            SET ${updates.join(', ')}
          WHERE id = $${paramIndex}
          RETURNING id,
                    matter_id AS "matterId",
                    title,
                    template_code AS "templateCode",
                    status,
                    created_at AS "createdAt",
                    updated_at AS "updatedAt"`,
        values
      )

      if (result.rows.length === 0) {
        await client.query('ROLLBACK')
        return res.status(404).json({ error: 'Report not found' })
      }

      // If template changed, merge sections and field values from new template
      if (templateCode !== undefined) {
        // Get new template's default sections
        const templateResult = await client.query(
          'SELECT default_sections FROM report_templates WHERE code = $1',
          [templateCode]
        )

        if (templateResult.rows.length > 0 && templateResult.rows[0].default_sections) {
          const newSections = templateResult.rows[0].default_sections

          // Get existing section codes for this report
          const existingSections = await client.query(
            'SELECT code FROM report_sections WHERE report_id = $1',
            [reportId]
          )
          const existingCodes = new Set(existingSections.rows.map(s => s.code))

          for (const section of newSections) {
            if (existingCodes.has(section.code)) {
              await client.query(
                `UPDATE report_sections SET display_order = $1, display_name = $2 WHERE report_id = $3 AND code = $4`,
                [section.display_order, section.display_name, reportId, section.code]
              )
            } else {
              await client.query(
                `INSERT INTO report_sections (report_id, code, display_name, display_order)
                 VALUES ($1, $2, $3, $4)`,
                [reportId, section.code, section.display_name, section.display_order]
              )
            }
          }
        }

        // Create field value rows for new template's field definitions that don't exist yet
        const fieldDefs = await client.query(
          'SELECT field_code FROM template_field_definitions WHERE template_code = $1',
          [templateCode]
        )
        const existingFields = await client.query(
          'SELECT field_code FROM report_field_values WHERE report_id = $1',
          [reportId]
        )
        const existingFieldCodes = new Set(existingFields.rows.map(f => f.field_code))

        for (const def of fieldDefs.rows) {
          if (!existingFieldCodes.has(def.field_code)) {
            await client.query(
              `INSERT INTO report_field_values (report_id, field_code, source) VALUES ($1, $2, 'manual')`,
              [reportId, def.field_code]
            )
          }
        }
      }

      await client.query('COMMIT')
      res.json(result.rows[0])
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  } catch (error) {
    next(error)
  }
})

// DELETE /reports/:reportId - Delete a report
router.delete('/:reportId', async (req, res, next) => {
  try {
    const { reportId } = req.params
    const result = await pool.query(
      'DELETE FROM reports WHERE id = $1 RETURNING id',
      [reportId]
    )
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Report not found' })
    }
    res.status(204).send()
  } catch (error) {
    next(error)
  }
})

// =============================================================================
// SECTIONS
// =============================================================================

// GET /reports/:reportId/sections - List sections for a report
router.get('/:reportId/sections', async (req, res, next) => {
  try {
    const { reportId } = req.params
    const result = await pool.query(
      `SELECT rs.id,
              rs.report_id AS "reportId",
              rs.code,
              rs.display_name AS "displayName",
              rs.display_order AS "displayOrder",
              rs.prose,
              rs.prose_generated_at AS "proseGeneratedAt",
              rs.metadata,
              rs.created_at AS "createdAt",
              (SELECT COUNT(*) FROM fact_section_assignments fsa WHERE fsa.section_id = rs.id) AS "factCount"
         FROM report_sections rs
        WHERE rs.report_id = $1
        ORDER BY rs.display_order ASC`,
      [reportId]
    )
    res.json({ sections: result.rows })
  } catch (error) {
    next(error)
  }
})

// GET /reports/:reportId/sections/:sectionId - Get a specific section with assigned facts
router.get('/:reportId/sections/:sectionId', async (req, res, next) => {
  try {
    const { sectionId } = req.params
    
    // Get section
    const sectionResult = await pool.query(
      `SELECT id,
              report_id AS "reportId",
              code,
              display_name AS "displayName",
              display_order AS "displayOrder",
              prose,
              prose_generated_at AS "proseGeneratedAt",
              metadata,
              created_at AS "createdAt"
         FROM report_sections
        WHERE id = $1`,
      [sectionId]
    )
    
    if (sectionResult.rows.length === 0) {
      return res.status(404).json({ error: 'Section not found' })
    }
    
    // Get assigned facts
    const factsResult = await pool.query(
      `SELECT f.id,
              f.message_id AS "messageId",
              f.thread_id AS "threadId",
              f.matter_id AS "matterId",
              f.sentence_id AS "sentenceId",
              f.original_text AS "originalText",
              f.edited_text AS "editedText",
              f.status,
              f.citations,
              f.created_at AS "createdAt",
              fsa.assigned_at AS "assignedAt"
         FROM facts f
         JOIN fact_section_assignments fsa ON fsa.fact_id = f.id
        WHERE fsa.section_id = $1
        ORDER BY f.created_at ASC`,
      [sectionId]
    )
    
    res.json({
      ...sectionResult.rows[0],
      facts: factsResult.rows
    })
  } catch (error) {
    next(error)
  }
})

// POST /reports/:reportId/sections - Create a new section
router.post('/:reportId/sections', async (req, res, next) => {
  try {
    const { reportId } = req.params
    const { code, displayName, displayOrder } = req.body
    
    if (!code || !displayName) {
      return res.status(400).json({ error: 'code and displayName are required' })
    }
    
    // Get max display order if not provided
    let order = displayOrder
    if (order === undefined) {
      const maxResult = await pool.query(
        'SELECT COALESCE(MAX(display_order), 0) + 1 AS next_order FROM report_sections WHERE report_id = $1',
        [reportId]
      )
      order = maxResult.rows[0].next_order
    }
    
    const result = await pool.query(
      `INSERT INTO report_sections (report_id, code, display_name, display_order)
       VALUES ($1, $2, $3, $4)
       RETURNING id,
                 report_id AS "reportId",
                 code,
                 display_name AS "displayName",
                 display_order AS "displayOrder",
                 prose,
                 prose_generated_at AS "proseGeneratedAt",
                 created_at AS "createdAt"`,
      [reportId, code, displayName, order]
    )
    
    res.status(201).json(result.rows[0])
  } catch (error) {
    next(error)
  }
})

// PATCH /reports/:reportId/sections/:sectionId - Update a section
router.patch('/:reportId/sections/:sectionId', async (req, res, next) => {
  try {
    const { sectionId } = req.params
    const { displayName, displayOrder, prose, metadata, proseGeneratedAt } = req.body
    
    const updates = []
    const values = []
    let paramIndex = 1
    
    if (displayName !== undefined) {
      updates.push(`display_name = $${paramIndex}`)
      values.push(displayName)
      paramIndex++
    }
    
    if (displayOrder !== undefined) {
      updates.push(`display_order = $${paramIndex}`)
      values.push(displayOrder)
      paramIndex++
    }
    
    if (prose !== undefined) {
      updates.push(`prose = $${paramIndex}`)
      values.push(prose)
      paramIndex++
      if (proseGeneratedAt !== undefined) {
        updates.push(`prose_generated_at = $${paramIndex}`)
        values.push(proseGeneratedAt)
        paramIndex++
      } else {
        // Clear generated timestamp if prose is manually edited
        updates.push(`prose_generated_at = NULL`)
      }
    }

    if (metadata !== undefined) {
      updates.push(`metadata = metadata || $${paramIndex}::jsonb`)
      values.push(JSON.stringify(metadata))
      paramIndex++
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No updates provided' })
    }
    
    updates.push('updated_at = NOW()')
    values.push(sectionId)
    
    const result = await pool.query(
      `UPDATE report_sections
          SET ${updates.join(', ')}
        WHERE id = $${paramIndex}
        RETURNING id,
                  report_id AS "reportId",
                  code,
                  display_name AS "displayName",
                  display_order AS "displayOrder",
                  prose,
                  prose_generated_at AS "proseGeneratedAt",
                  metadata,
                  created_at AS "createdAt"`,
      values
    )

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Section not found' })
    }

    res.json(result.rows[0])
  } catch (error) {
    next(error)
  }
})

// DELETE /reports/:reportId/sections/:sectionId - Delete a section
router.delete('/:reportId/sections/:sectionId', async (req, res, next) => {
  try {
    const { sectionId } = req.params
    const result = await pool.query(
      'DELETE FROM report_sections WHERE id = $1 RETURNING id',
      [sectionId]
    )
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Section not found' })
    }
    res.status(204).send()
  } catch (error) {
    next(error)
  }
})

// =============================================================================
// FACT-SECTION ASSIGNMENTS
// =============================================================================

// POST /reports/sections/:sectionId/facts - Assign facts to a section
router.post('/sections/:sectionId/facts', async (req, res, next) => {
  try {
    const { sectionId } = req.params
    const { factIds } = req.body
    
    if (!factIds || !Array.isArray(factIds) || factIds.length === 0) {
      return res.status(400).json({ error: 'factIds array is required' })
    }
    
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      
      const assignments = []
      for (const factId of factIds) {
        const result = await client.query(
          `INSERT INTO fact_section_assignments (fact_id, section_id)
           VALUES ($1, $2)
           ON CONFLICT (fact_id, section_id) DO NOTHING
           RETURNING id, fact_id AS "factId", section_id AS "sectionId", assigned_at AS "assignedAt"`,
          [factId, sectionId]
        )
        if (result.rows.length > 0) {
          assignments.push(result.rows[0])
        }
      }
      
      await client.query('COMMIT')
      res.status(201).json({ assignments })
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  } catch (error) {
    next(error)
  }
})

// DELETE /reports/sections/:sectionId/facts/:factId - Unassign a fact from a section
router.delete('/sections/:sectionId/facts/:factId', async (req, res, next) => {
  try {
    const { sectionId, factId } = req.params
    const result = await pool.query(
      'DELETE FROM fact_section_assignments WHERE section_id = $1 AND fact_id = $2 RETURNING id',
      [sectionId, factId]
    )
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Assignment not found' })
    }
    res.status(204).send()
  } catch (error) {
    next(error)
  }
})

// =============================================================================
// PROSE GENERATION
// =============================================================================

// POST /reports/:reportId/sections/:sectionId/generate-prose - Generate prose from facts
router.post('/:reportId/sections/:sectionId/generate-prose', async (req, res, next) => {
  try {
    const { sectionId } = req.params

    // Get section info
    const sectionResult = await pool.query(
      `SELECT id, code, display_name AS "displayName" FROM report_sections WHERE id = $1`,
      [sectionId]
    )
    if (sectionResult.rows.length === 0) {
      return res.status(404).json({ error: 'Section not found' })
    }
    const section = sectionResult.rows[0]

    // Get assigned facts (only accepted facts)
    const factsResult = await pool.query(
      `SELECT f.original_text AS "originalText",
              f.edited_text AS "editedText",
              f.status
         FROM facts f
         JOIN fact_section_assignments fsa ON fsa.fact_id = f.id
        WHERE fsa.section_id = $1
          AND f.status = 'accepted'
        ORDER BY f.created_at ASC`,
      [sectionId]
    )

    if (factsResult.rows.length === 0) {
      return res.status(400).json({ error: 'No accepted facts to generate prose from' })
    }

    // Build facts list
    const factTexts = factsResult.rows.map(f => f.editedText || f.originalText)

    // Call the Agent's /generate-prose endpoint
    const AGENT_URL = process.env.AGENT_URL || 'http://orchard-agent:8001'
    
    console.log(`[reports] Calling Agent to generate prose for section '${section.code}' with ${factTexts.length} facts`)

    const agentResponse = await fetch(`${AGENT_URL}/generate-prose`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        facts: factTexts,
        section_code: section.code,
        section_name: section.displayName,
        // prose_prompt not provided - Agent will fetch from DB by section_code
      }),
    })

    if (!agentResponse.ok) {
      const errorText = await agentResponse.text()
      console.error('[reports] Agent error:', errorText)
      return res.status(502).json({ error: 'Failed to generate prose from Agent' })
    }

    const data = await agentResponse.json()
    const generatedProse = data.prose || ''

    if (!generatedProse) {
      return res.status(500).json({ error: 'No prose generated' })
    }

    // Save the generated prose
    await pool.query(
      `UPDATE report_sections
          SET prose = $1, prose_generated_at = NOW(), updated_at = NOW()
        WHERE id = $2`,
      [generatedProse, sectionId]
    )

    res.json({
      prose: generatedProse,
      factCount: factsResult.rows.length,
    })
  } catch (error) {
    next(error)
  }
})

export default router
