// routes/prompts.js
// CRUD endpoints for centralized prompt management

import express from 'express';
import pool from '../config/database.js';

const router = express.Router();

/**
 * GET /api/prompts
 * List all prompts, optionally filtered by service
 */
router.get('/', async (req, res, next) => {
  try {
    const { service } = req.query;
    
    let query = `
      SELECT 
        id,
        service,
        name,
        description,
        content,
        created_at AS "createdAt",
        updated_at AS "updatedAt"
      FROM prompts
    `;
    const params = [];
    
    if (service) {
      query += ' WHERE service = $1';
      params.push(service);
    }
    
    query += ' ORDER BY service, name';
    
    const result = await pool.query(query, params);
    res.json({ prompts: result.rows });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/prompts/:service/:name
 * Get a single prompt by service and name
 */
router.get('/:service/:name', async (req, res, next) => {
  try {
    const { service, name } = req.params;
    
    const result = await pool.query(
      `SELECT 
        id,
        service,
        name,
        description,
        content,
        created_at AS "createdAt",
        updated_at AS "updatedAt"
      FROM prompts
      WHERE service = $1 AND name = $2`,
      [service, name]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ 
        error: `Prompt not found: ${service}/${name}` 
      });
    }
    
    res.json({ prompt: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/prompts/:service/:name
 * Update a prompt's content (and optionally description)
 */
router.put('/:service/:name', async (req, res, next) => {
  try {
    const { service, name } = req.params;
    const { content, description } = req.body;
    
    if (!content || typeof content !== 'string') {
      return res.status(400).json({ 
        error: 'Content is required and must be a string' 
      });
    }
    
    const result = await pool.query(
      `UPDATE prompts
       SET content = $1,
           description = COALESCE($2, description),
           updated_at = NOW()
       WHERE service = $3 AND name = $4
       RETURNING 
         id,
         service,
         name,
         description,
         content,
         created_at AS "createdAt",
         updated_at AS "updatedAt"`,
      [content, description || null, service, name]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ 
        error: `Prompt not found: ${service}/${name}` 
      });
    }
    
    res.json({ prompt: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/prompts
 * Create a new prompt (for extensibility)
 */
router.post('/', async (req, res, next) => {
  try {
    const { service, name, description, content } = req.body;
    
    if (!service || !name || !content) {
      return res.status(400).json({ 
        error: 'service, name, and content are required' 
      });
    }
    
    const result = await pool.query(
      `INSERT INTO prompts (service, name, description, content)
       VALUES ($1, $2, $3, $4)
       RETURNING 
         id,
         service,
         name,
         description,
         content,
         created_at AS "createdAt",
         updated_at AS "updatedAt"`,
      [service, name, description || null, content]
    );
    
    res.status(201).json({ prompt: result.rows[0] });
  } catch (error) {
    if (error.code === '23505') {
      // Unique constraint violation
      return res.status(409).json({ 
        error: `Prompt already exists: ${req.body.service}/${req.body.name}` 
      });
    }
    next(error);
  }
});

/**
 * DELETE /api/prompts/:service/:name
 * Delete a prompt (use with caution)
 */
router.delete('/:service/:name', async (req, res, next) => {
  try {
    const { service, name } = req.params;
    
    const result = await pool.query(
      `DELETE FROM prompts
       WHERE service = $1 AND name = $2
       RETURNING id`,
      [service, name]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ 
        error: `Prompt not found: ${service}/${name}` 
      });
    }
    
    res.json({ deleted: true });
  } catch (error) {
    next(error);
  }
});

export default router;
