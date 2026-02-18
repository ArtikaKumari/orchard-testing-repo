// routes/categories.js
// Document category enumeration endpoint

import express from 'express';
import pool from '../config/database.js';

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id,
              code,
              display_name AS "displayName",
              description,
              created_at AS "createdAt"
         FROM document_categories
        ORDER BY display_name`
    );

    res.json({ categories: result.rows });
  } catch (error) {
    next(error);
  }
});

export default router;

