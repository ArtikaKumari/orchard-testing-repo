// routes/template-fields.js
// CRUD for template field definitions

import express from 'express'
import pool from '../config/database.js'

const router = express.Router()

// GET /:templateCode - Get all field definitions for a template
router.get('/:templateCode', async (req, res, next) => {
  try {
    const { templateCode } = req.params
    const result = await pool.query(
      `SELECT id,
              template_code AS "templateCode",
              field_code AS "fieldCode",
              field_type AS "fieldType",
              display_name AS "displayName",
              display_order AS "displayOrder",
              group_name AS "groupName",
              allowed_values AS "allowedValues",
              placeholder,
              required,
              metadata,
              created_at AS "createdAt"
         FROM template_field_definitions
        WHERE template_code = $1
        ORDER BY display_order ASC`,
      [templateCode]
    )
    res.json({ fields: result.rows })
  } catch (error) {
    next(error)
  }
})

// POST / - Create a new field definition
router.post('/', async (req, res, next) => {
  try {
    const { templateCode, fieldCode, fieldType, displayName, displayOrder, groupName, allowedValues, placeholder, required } = req.body

    if (!templateCode || !fieldCode || !fieldType || !displayName) {
      return res.status(400).json({ error: 'templateCode, fieldCode, fieldType, and displayName are required' })
    }

    if (allowedValues !== undefined && !Array.isArray(allowedValues)) {
      return res.status(400).json({ error: 'allowedValues must be an array' })
    }

    const result = await pool.query(
      `INSERT INTO template_field_definitions
        (template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)
       RETURNING id,
                 template_code AS "templateCode",
                 field_code AS "fieldCode",
                 field_type AS "fieldType",
                 display_name AS "displayName",
                 display_order AS "displayOrder",
                 group_name AS "groupName",
                 allowed_values AS "allowedValues",
                 placeholder,
                 required,
                 created_at AS "createdAt"`,
      [templateCode, fieldCode, fieldType, displayName, displayOrder || 0, groupName || null, allowedValues ? JSON.stringify(allowedValues) : null, placeholder || null, required || false]
    )
    res.status(201).json(result.rows[0])
  } catch (error) {
    next(error)
  }
})

// PATCH /:fieldId - Update a field definition
router.patch('/:fieldId', async (req, res, next) => {
  try {
    const { fieldId } = req.params
    const { displayName, displayOrder, groupName, allowedValues, placeholder, required } = req.body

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

    if (groupName !== undefined) {
      updates.push(`group_name = $${paramIndex}`)
      values.push(groupName)
      paramIndex++
    }

    if (allowedValues !== undefined) {
      updates.push(`allowed_values = $${paramIndex}::jsonb`)
      values.push(JSON.stringify(allowedValues))
      paramIndex++
    }

    if (placeholder !== undefined) {
      updates.push(`placeholder = $${paramIndex}`)
      values.push(placeholder)
      paramIndex++
    }

    if (required !== undefined) {
      updates.push(`required = $${paramIndex}`)
      values.push(required)
      paramIndex++
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No updates provided' })
    }

    updates.push('updated_at = NOW()')
    values.push(fieldId)

    const result = await pool.query(
      `UPDATE template_field_definitions
          SET ${updates.join(', ')}
        WHERE id = $${paramIndex}
        RETURNING id,
                  template_code AS "templateCode",
                  field_code AS "fieldCode",
                  field_type AS "fieldType",
                  display_name AS "displayName",
                  display_order AS "displayOrder",
                  group_name AS "groupName",
                  allowed_values AS "allowedValues",
                  placeholder,
                  required,
                  created_at AS "createdAt"`,
      values
    )

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Field definition not found' })
    }

    res.json(result.rows[0])
  } catch (error) {
    next(error)
  }
})

// DELETE /:fieldId - Delete a field definition
router.delete('/:fieldId', async (req, res, next) => {
  try {
    const { fieldId } = req.params
    const result = await pool.query(
      'DELETE FROM template_field_definitions WHERE id = $1 RETURNING id',
      [fieldId]
    )
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Field definition not found' })
    }
    res.status(204).send()
  } catch (error) {
    next(error)
  }
})

export default router
