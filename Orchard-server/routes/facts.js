// routes/facts.js
// Facts CRUD for expert actions on verified claims

import express from 'express'
import pool from '../config/database.js'

const router = express.Router()

const FACT_COLUMNS = `
  f.id,
  f.message_id AS "messageId",
  f.thread_id AS "threadId",
  f.matter_id AS "matterId",
  f.sentence_id AS "sentenceId",
  f.category,
  f.original_text AS "originalText",
  f.edited_text AS "editedText",
  f.status,
  f.reviewed_at AS "reviewedAt",
  f.citations,
  f.retrieved_pages AS "retrievedPages",
  f.created_at AS "createdAt"
`

/** Extract category from sentenceId (format: fq-{category}-{query_code}-{index}) */
function extractCategory(sentenceId) {
  if (!sentenceId || !sentenceId.startsWith('fq-')) return null
  const categories = ['claimant_background', 'initial_treatment', 'comprehensive_summary', 'past_treatment', 'radiology_reports']
  const rest = sentenceId.slice(3)
  return categories.find(c => rest.startsWith(c)) || null
}

const FACT_COLUMNS_WITH_ASSIGNMENTS = `
  ${FACT_COLUMNS},
  COALESCE(
    (
      SELECT json_agg(json_build_object('sectionId', fsa.section_id, 'assignedAt', fsa.assigned_at))
      FROM fact_section_assignments fsa
      WHERE fsa.fact_id = f.id
    ),
    '[]'::json
  ) AS "sectionAssignments"
`

const LIST_FACTS_FILTERS = {
  matter: 'f.matter_id',
  thread: 'f.thread_id',
}

function toJsonb(value, fallback = []) {
  return JSON.stringify(value ?? fallback)
}

async function listFactsBy(filterKey, value) {
  const column = LIST_FACTS_FILTERS[filterKey]
  const query = `
    SELECT ${FACT_COLUMNS_WITH_ASSIGNMENTS}
    FROM facts f
    WHERE ${column} = $1
    ORDER BY f.created_at ASC
  `
  const result = await pool.query(query, [value])
  return result.rows
}

async function getFactByIdWithAssignments(factId) {
  const query = `
    SELECT ${FACT_COLUMNS_WITH_ASSIGNMENTS}
    FROM facts f
    WHERE f.id = $1
  `
  const result = await pool.query(query, [factId])
  return result.rows[0]
}

async function resolveMatterId(threadId, matterId) {
  if (matterId) return matterId

  const result = await pool.query('SELECT matter_id FROM chat_threads WHERE id = $1', [threadId])
  if (result.rows.length === 0) return matterId

  return result.rows[0].matter_id
}

// GET /facts/matter/:matterId - List facts for a matter
router.get('/matter/:matterId', async (req, res, next) => {
  try {
    const { matterId } = req.params
    const facts = await listFactsBy('matter', matterId)
    res.json({ facts })
  } catch (error) {
    next(error)
  }
})

// GET /facts/thread/:threadId - List facts for a thread
router.get('/thread/:threadId', async (req, res, next) => {
  try {
    const { threadId } = req.params
    const facts = await listFactsBy('thread', threadId)
    res.json({ facts })
  } catch (error) {
    next(error)
  }
})

// GET /facts/:threadId - List facts for a thread (legacy route, kept for compatibility)
router.get('/:threadId', async (req, res, next) => {
  try {
    const { threadId } = req.params
    const facts = await listFactsBy('thread', threadId)
    res.json({ facts })
  } catch (error) {
    next(error)
  }
})

// POST /facts - Create a new fact
router.post('/', async (req, res, next) => {
  try {
    const { messageId, threadId, matterId, sentenceId, originalText, citations, retrievedPages } = req.body
    if (!messageId || !threadId || !sentenceId || !originalText) {
      return res.status(400).json({ error: 'messageId, threadId, sentenceId, and originalText are required' })
    }

    const resolvedMatterId = await resolveMatterId(threadId, matterId)

    const category = extractCategory(sentenceId)

    const result = await pool.query(
      `INSERT INTO facts (message_id, thread_id, matter_id, sentence_id, category, original_text, citations, retrieved_pages)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb)
       RETURNING ${FACT_COLUMNS.replaceAll('f.', '')}`,
      [
        messageId,
        threadId,
        resolvedMatterId,
        sentenceId,
        category,
        originalText,
        toJsonb(citations),
        toJsonb(retrievedPages),
      ]
    )
    res.status(201).json(result.rows[0])
  } catch (error) {
    next(error)
  }
})

// PATCH /facts/:id - Update a fact (edit, accept, remove, citations)
router.patch('/:id', async (req, res, next) => {
  try {
    const { id } = req.params
    const { editedText, status, citations } = req.body

    const updates = []
    const values = []
    let paramIndex = 1

    if (editedText !== undefined) {
      updates.push(`edited_text = $${paramIndex}`)
      values.push(editedText)
      paramIndex++
    }

    if (status !== undefined) {
      updates.push(`status = $${paramIndex}`)
      values.push(status)
      paramIndex++
      updates.push(`reviewed_at = NOW()`)
    }

    if (citations !== undefined) {
      updates.push(`citations = $${paramIndex}::jsonb`)
      values.push(JSON.stringify(citations))
      paramIndex++
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No updates provided' })
    }

    values.push(id)

    const result = await pool.query(
      `UPDATE facts
          SET ${updates.join(', ')}
        WHERE id = $${paramIndex}
        RETURNING ${FACT_COLUMNS.replaceAll('f.', '')}`,
      values
    )

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Fact not found' })
    }

    res.json(result.rows[0])
  } catch (error) {
    next(error)
  }
})

// POST /facts/:id/sections - Assign a fact to multiple sections
router.post('/:id/sections', async (req, res, next) => {
  try {
    const { id } = req.params
    const { sectionIds } = req.body

    if (!sectionIds || !Array.isArray(sectionIds)) {
      return res.status(400).json({ error: 'sectionIds array is required' })
    }

    const client = await pool.connect()
    try {
      await client.query('BEGIN')

      // Remove existing assignments
      await client.query(
        'DELETE FROM fact_section_assignments WHERE fact_id = $1',
        [id]
      )

      // Add new assignments
      for (const sectionId of sectionIds) {
        await client.query(
          `INSERT INTO fact_section_assignments (fact_id, section_id)
           VALUES ($1, $2)
           ON CONFLICT (fact_id, section_id) DO NOTHING`,
          [id, sectionId]
        )
      }

      await client.query('COMMIT')

      // Return updated fact with assignments
      const fact = await getFactByIdWithAssignments(id)
      res.json(fact)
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

// DELETE /facts/:id - Hard delete a fact
router.delete('/:id', async (req, res, next) => {
  try {
    const { id } = req.params
    const result = await pool.query('DELETE FROM facts WHERE id = $1 RETURNING id', [id])
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Fact not found' })
    }
    res.status(204).send()
  } catch (error) {
    next(error)
  }
})

export default router
