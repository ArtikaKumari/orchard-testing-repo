// routes/report-fields.js
// Report field values with provenance, conflict resolution, and version history

import express from 'express'
import pool from '../config/database.js'

const router = express.Router()

// GET /:reportId - Get all field values for a report (joined with definitions)
router.get('/:reportId', async (req, res, next) => {
  try {
    const { reportId } = req.params
    const result = await pool.query(
      `SELECT rfv.id,
              rfv.report_id AS "reportId",
              rfv.field_code AS "fieldCode",
              rfv.value,
              rfv.source,
              rfv.source_metadata AS "sourceMetadata",
              rfv.conflict_flag AS "conflictFlag",
              rfv.last_modified_by AS "lastModifiedBy",
              rfv.created_at AS "createdAt",
              rfv.updated_at AS "updatedAt",
              tfd.field_type AS "fieldType",
              tfd.display_name AS "displayName",
              tfd.display_order AS "displayOrder",
              tfd.group_name AS "groupName",
              tfd.allowed_values AS "allowedValues",
              tfd.placeholder,
              tfd.required
         FROM report_field_values rfv
         JOIN reports r ON r.id = rfv.report_id
         LEFT JOIN template_field_definitions tfd
           ON tfd.template_code = r.template_code
           AND tfd.field_code = rfv.field_code
        WHERE rfv.report_id = $1
        ORDER BY tfd.display_order ASC NULLS LAST`,
      [reportId]
    )
    res.json({ fields: result.rows })
  } catch (error) {
    next(error)
  }
})

// PATCH /:reportId/:fieldCode - Update a single field value (with version archiving)
router.patch('/:reportId/:fieldCode', async (req, res, next) => {
  try {
    const { reportId, fieldCode } = req.params
    const { value, source } = req.body
    const effectiveSource = source || 'manual'

    const client = await pool.connect()
    try {
      await client.query('BEGIN')

      // Lock, archive, and update atomically
      const result = await client.query(
        `WITH locked AS (
           SELECT id, report_id, field_code, value, source, source_metadata
             FROM report_field_values
            WHERE report_id = $3 AND field_code = $4
              FOR UPDATE
         ),
         archived AS (
           INSERT INTO report_field_versions (report_id, field_code, value, source, source_metadata)
           SELECT report_id, field_code, value, source, source_metadata
             FROM locked
            WHERE value IS NOT NULL
         )
         UPDATE report_field_values rfv
            SET value = $1,
                source = $2,
                conflict_flag = false,
                updated_at = NOW()
           FROM locked
          WHERE rfv.id = locked.id
          RETURNING rfv.id,
                    rfv.report_id AS "reportId",
                    rfv.field_code AS "fieldCode",
                    rfv.value,
                    rfv.source,
                    rfv.source_metadata AS "sourceMetadata",
                    rfv.conflict_flag AS "conflictFlag",
                    rfv.updated_at AS "updatedAt"`,
        [value, effectiveSource, reportId, fieldCode]
      )

      if (result.rows.length === 0) {
        // Field doesn't exist yet — create it (for custom fields not in template)
        const insertResult = await client.query(
          `INSERT INTO report_field_values (report_id, field_code, value, source)
           VALUES ($1, $2, $3, $4)
           RETURNING id,
                     report_id AS "reportId",
                     field_code AS "fieldCode",
                     value,
                     source,
                     source_metadata AS "sourceMetadata",
                     conflict_flag AS "conflictFlag",
                     updated_at AS "updatedAt"`,
          [reportId, fieldCode, value, effectiveSource]
        )
        await client.query('COMMIT')
        return res.json(insertResult.rows[0])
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

// GET /:reportId/:fieldCode/versions - Get version history for a field
router.get('/:reportId/:fieldCode/versions', async (req, res, next) => {
  try {
    const { reportId, fieldCode } = req.params
    const result = await pool.query(
      `SELECT id,
              report_id AS "reportId",
              field_code AS "fieldCode",
              value,
              source,
              source_metadata AS "sourceMetadata",
              created_at AS "createdAt"
         FROM report_field_versions
        WHERE report_id = $1 AND field_code = $2
        ORDER BY created_at DESC`,
      [reportId, fieldCode]
    )
    res.json({ versions: result.rows })
  } catch (error) {
    next(error)
  }
})

// POST /:reportId/:fieldCode/restore - Restore a previous version
router.post('/:reportId/:fieldCode/restore', async (req, res, next) => {
  try {
    const { reportId, fieldCode } = req.params
    const { versionId } = req.body

    if (!versionId) {
      return res.status(400).json({ error: 'versionId is required' })
    }

    const client = await pool.connect()
    try {
      await client.query('BEGIN')

      // Get the version to restore
      const versionResult = await client.query(
        'SELECT value, source, source_metadata FROM report_field_versions WHERE id = $1 AND report_id = $2 AND field_code = $3',
        [versionId, reportId, fieldCode]
      )

      if (versionResult.rows.length === 0) {
        await client.query('ROLLBACK')
        return res.status(404).json({ error: 'Version not found' })
      }

      const version = versionResult.rows[0]

      // Lock, archive current, then restore — atomic
      const result = await client.query(
        `WITH locked AS (
           SELECT id, report_id, field_code, value, source, source_metadata
             FROM report_field_values
            WHERE report_id = $4 AND field_code = $5
              FOR UPDATE
         ),
         archived AS (
           INSERT INTO report_field_versions (report_id, field_code, value, source, source_metadata)
           SELECT report_id, field_code, value, source, source_metadata
             FROM locked
            WHERE value IS NOT NULL
         )
         UPDATE report_field_values rfv
            SET value = $1,
                source = $2,
                source_metadata = $3,
                conflict_flag = false,
                updated_at = NOW()
           FROM locked
          WHERE rfv.id = locked.id
          RETURNING rfv.id,
                    rfv.report_id AS "reportId",
                    rfv.field_code AS "fieldCode",
                    rfv.value,
                    rfv.source,
                    rfv.source_metadata AS "sourceMetadata",
                    rfv.conflict_flag AS "conflictFlag",
                    rfv.updated_at AS "updatedAt"`,
        [version.value, version.source, version.source_metadata, reportId, fieldCode]
      )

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

// PATCH /:reportId - Bulk update multiple field values at once
router.patch('/:reportId', async (req, res, next) => {
  try {
    const { reportId } = req.params
    const { fields } = req.body // { fieldCode: value, ... }

    if (!fields || typeof fields !== 'object') {
      return res.status(400).json({ error: 'fields object is required' })
    }

    const client = await pool.connect()
    try {
      await client.query('BEGIN')

      const updated = []
      for (const [fieldCode, value] of Object.entries(fields)) {
        // Archive existing value (with row lock) then upsert new value
        await client.query(
          `WITH locked AS (
             SELECT report_id, field_code, value, source, source_metadata
               FROM report_field_values
              WHERE report_id = $1 AND field_code = $2
                FOR UPDATE
           )
           INSERT INTO report_field_versions (report_id, field_code, value, source, source_metadata)
           SELECT report_id, field_code, value, source, source_metadata
             FROM locked
            WHERE value IS NOT NULL`,
          [reportId, fieldCode]
        )

        const result = await client.query(
          `INSERT INTO report_field_values (report_id, field_code, value, source, conflict_flag)
           VALUES ($1, $2, $3, 'manual', false)
           ON CONFLICT (report_id, field_code)
           DO UPDATE SET value = EXCLUDED.value,
                         source = 'manual',
                         conflict_flag = false,
                         updated_at = NOW()
           RETURNING field_code AS "fieldCode", value`,
          [reportId, fieldCode, value]
        )
        if (result.rows.length > 0) {
          updated.push(result.rows[0])
        }
      }

      await client.query('COMMIT')
      res.json({ updated })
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

// POST /:reportId/resolve-conflicts - Resolve conflicting field values
router.post('/:reportId/resolve-conflicts', async (req, res, next) => {
  try {
    const { reportId } = req.params
    const { resolutions } = req.body // [{ fieldCode, chosenValue, chosenSource }]

    if (!resolutions || !Array.isArray(resolutions)) {
      return res.status(400).json({ error: 'resolutions array is required' })
    }

    const VALID_SOURCES = ['manual', 'clickup', 'loi', 'agent']
    for (const resolution of resolutions) {
      if (!resolution.fieldCode || !VALID_SOURCES.includes(resolution.chosenSource)) {
        return res.status(400).json({ error: `Invalid resolution: fieldCode and chosenSource (${VALID_SOURCES.join(', ')}) are required` })
      }
    }

    const client = await pool.connect()
    try {
      await client.query('BEGIN')

      for (const resolution of resolutions) {
        await client.query(
          `UPDATE report_field_values
              SET value = $1,
                  source = $2,
                  conflict_flag = false,
                  updated_at = NOW()
            WHERE report_id = $3 AND field_code = $4`,
          [resolution.chosenValue, resolution.chosenSource, reportId, resolution.fieldCode]
        )
      }

      await client.query('COMMIT')
      res.json({ resolved: resolutions.length })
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

export default router
