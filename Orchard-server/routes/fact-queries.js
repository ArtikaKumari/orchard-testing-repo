// routes/fact-queries.js
// Fact-query definitions for deterministic fact extraction

import express from 'express';
import pool from '../config/database.js';

const router = express.Router();

/**
 * GET /fact-queries
 * List fact-queries, optionally filtered by section
 * Query params:
 *   - section: filter by section_code
 *   - active: filter by active status (default: true)
 */
router.get('/', async (req, res, next) => {
  try {
    const { section, active = 'true' } = req.query;
    const isActive = active === 'true';

    let query = `
      SELECT id,
             section_code AS "sectionCode",
             query_code AS "queryCode",
             display_order AS "displayOrder",
             question,
             search_terms AS "searchTerms",
             prompt_template AS "promptTemplate",
             output_guidance AS "outputGuidance",
             active,
             created_at AS "createdAt",
             updated_at AS "updatedAt"
        FROM fact_queries
       WHERE active = $1
    `;
    const params = [isActive];

    if (section) {
      query += ` AND section_code = $2`;
      params.push(section);
    }

    query += ` ORDER BY section_code, display_order`;

    const result = await pool.query(query, params);

    res.json({ factQueries: result.rows });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /fact-queries/:id
 * Get a single fact-query by ID
 */
router.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `SELECT id,
              section_code AS "sectionCode",
              query_code AS "queryCode",
              display_order AS "displayOrder",
              question,
              search_terms AS "searchTerms",
              prompt_template AS "promptTemplate",
              output_guidance AS "outputGuidance",
              active,
              created_at AS "createdAt",
              updated_at AS "updatedAt"
         FROM fact_queries
        WHERE id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Fact-query not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /fact-queries
 * Create a new fact-query
 */
router.post('/', async (req, res, next) => {
  try {
    const {
      section_code: sectionCode,
      query_code: queryCode,
      display_order: displayOrder,
      question,
      search_terms: searchTerms,
      prompt_template: promptTemplate,
      output_guidance: outputGuidance,
    } = req.body || {};

    if (!sectionCode || !queryCode || displayOrder == null || !question || !searchTerms || !promptTemplate) {
      return res.status(400).json({
        error: 'Required fields: section_code, query_code, display_order, question, search_terms, prompt_template',
      });
    }

    const result = await pool.query(
      `INSERT INTO fact_queries (section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id,
                 section_code AS "sectionCode",
                 query_code AS "queryCode",
                 display_order AS "displayOrder",
                 question,
                 search_terms AS "searchTerms",
                 prompt_template AS "promptTemplate",
                 output_guidance AS "outputGuidance",
                 active,
                 created_at AS "createdAt",
                 updated_at AS "updatedAt"`,
      [sectionCode, queryCode, displayOrder, question, searchTerms, promptTemplate, outputGuidance]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    // Handle unique constraint violation
    if (error.code === '23505') {
      return res.status(409).json({
        error: `Fact-query with section_code '${req.body.section_code}' and query_code '${req.body.query_code}' already exists`,
      });
    }
    next(error);
  }
});

/**
 * PATCH /fact-queries/:id
 * Update a fact-query
 */
router.patch('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const updates = req.body || {};

    // Build dynamic update query
    const allowedFields = [
      'section_code',
      'query_code',
      'display_order',
      'question',
      'search_terms',
      'prompt_template',
      'output_guidance',
      'active',
    ];

    const setClauses = [];
    const values = [];
    let paramIndex = 1;

    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.includes(key) && value !== undefined) {
        setClauses.push(`${key} = $${paramIndex}`);
        values.push(value);
        paramIndex++;
      }
    }

    if (setClauses.length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    values.push(id);

    const result = await pool.query(
      `UPDATE fact_queries
          SET ${setClauses.join(', ')}
        WHERE id = $${paramIndex}
       RETURNING id,
                 section_code AS "sectionCode",
                 query_code AS "queryCode",
                 display_order AS "displayOrder",
                 question,
                 search_terms AS "searchTerms",
                 prompt_template AS "promptTemplate",
                 output_guidance AS "outputGuidance",
                 active,
                 created_at AS "createdAt",
                 updated_at AS "updatedAt"`,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Fact-query not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({
        error: 'Update would create duplicate section_code/query_code combination',
      });
    }
    next(error);
  }
});

/**
 * DELETE /fact-queries/:id
 * Delete a fact-query (or set inactive)
 */
router.delete('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { hard } = req.query;

    if (hard === 'true') {
      // Hard delete
      const result = await pool.query(
        `DELETE FROM fact_queries WHERE id = $1 RETURNING id`,
        [id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Fact-query not found' });
      }

      res.json({ deleted: true, id });
    } else {
      // Soft delete (set inactive)
      const result = await pool.query(
        `UPDATE fact_queries SET active = false WHERE id = $1 RETURNING id`,
        [id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Fact-query not found' });
      }

      res.json({ deactivated: true, id });
    }
  } catch (error) {
    next(error);
  }
});

/**
 * GET /fact-queries/sections/list
 * Get list of unique section codes
 */
router.get('/sections/list', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT DISTINCT section_code AS "sectionCode",
              COUNT(*)::int AS "queryCount"
         FROM fact_queries
        WHERE active = true
        GROUP BY section_code
        ORDER BY section_code`
    );

    res.json({ sections: result.rows });
  } catch (error) {
    next(error);
  }
});

export default router;
