// routes/chat.js
// Chat threads and message history

import express from 'express';
import pool from '../config/database.js';

const router = express.Router();

router.get('/threads', async (req, res, next) => {
  try {
    const { matter_id: matterId, mode } = req.query;
    if (!matterId) {
      return res.status(400).json({ error: 'matter_id is required' });
    }

    let query = `
      SELECT id,
             matter_id AS "matterId",
             title,
             mode,
             created_at AS "createdAt",
             updated_at AS "updatedAt"
        FROM chat_threads
       WHERE matter_id = $1
    `;
    
    const params = [matterId];
    
    if (mode) {
      query += ` AND mode = $2`;
      params.push(mode);
    }
    
    query += ` ORDER BY updated_at DESC`;

    const result = await pool.query(query, params);

    res.json({ threads: result.rows });
  } catch (error) {
    next(error);
  }
});

router.post('/threads', async (req, res, next) => {
  try {
    const { matter_id: matterId, title, mode = 'facts' } = req.body || {};
    if (!matterId) {
      return res.status(400).json({ error: 'matter_id is required' });
    }

    const threadTitle = title?.trim() || `Chat ${new Date().toLocaleString('en-GB')}`;

    const result = await pool.query(
      `INSERT INTO chat_threads (matter_id, title, mode)
       VALUES ($1, $2, $3)
       RETURNING id,
                 matter_id AS "matterId",
                 title,
                 mode,
                 created_at AS "createdAt",
                 updated_at AS "updatedAt"`,
      [matterId, threadTitle, mode]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.patch('/threads/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { title } = req.body || {};

    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'title is required' });
    }

    const result = await pool.query(
      `UPDATE chat_threads
          SET title = $1,
              updated_at = NOW()
        WHERE id = $2
        RETURNING id,
                  matter_id AS "matterId",
                  title,
                  created_at AS "createdAt",
                  updated_at AS "updatedAt"`,
      [title.trim(), id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Thread not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.delete('/threads/:id', async (req, res, next) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `DELETE FROM chat_threads WHERE id = $1 RETURNING id`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Thread not found' });
    }

    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

router.get('/threads/:id/messages', async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      `SELECT id,
              thread_id AS "threadId",
              role,
              content,
              metadata,
              created_at AS "createdAt"
         FROM chat_messages
        WHERE thread_id = $1
        ORDER BY created_at ASC`,
      [id]
    );

    res.json({ messages: result.rows });
  } catch (error) {
    next(error);
  }
});

router.get('/threads/:id/retrieved-pages', async (req, res, next) => {
  try {
    const { id } = req.params;
    const limit = Math.min(parseInt(req.query.limit, 10) || 200, 1000);

    const result = await pool.query(
      `WITH resources AS (
         SELECT created_at,
                jsonb_array_elements(metadata->'retrieved_resources') AS item
           FROM chat_messages
          WHERE thread_id = $1
            AND metadata ? 'retrieved_resources'
       ),
       dedup AS (
         SELECT item->>'document_id' AS document_id,
                (item->>'page')::int AS page,
                item->>'document_title' AS document_title,
                MAX(created_at) AS last_seen
           FROM resources
          WHERE item ? 'document_id'
            AND item ? 'page'
          GROUP BY document_id, page, document_title
       )
       SELECT document_id AS "documentId",
              page AS "page",
              document_title AS "documentTitle",
              last_seen AS "lastSeen"
         FROM dedup
        ORDER BY last_seen DESC
        LIMIT $2`,
      [id, limit]
    );

    res.json({ pages: result.rows });
  } catch (error) {
    next(error);
  }
});

router.post('/threads/:id/messages', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { role, content, metadata } = req.body || {};

    // Role is required, but content can be empty string (for placeholder messages)
    if (!role) {
      return res.status(400).json({ error: 'role is required' });
    }

    // Allow empty string for placeholder messages, but content must be defined
    if (content === undefined || content === null) {
      return res.status(400).json({ error: 'content is required (can be empty string for placeholders)' });
    }

    const result = await pool.query(
      `INSERT INTO chat_messages (thread_id, role, content, metadata)
       VALUES ($1, $2, $3, $4)
       RETURNING id,
                 thread_id AS "threadId",
                 role,
                 content,
                 metadata,
                 created_at AS "createdAt"`,
      [id, role, content, metadata || {}]
    );

    await pool.query(
      `UPDATE chat_threads
          SET updated_at = NOW()
        WHERE id = $1`,
      [id]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.patch('/threads/:threadId/messages/:messageId', async (req, res, next) => {
  try {
    const { threadId, messageId } = req.params;
    const { content, metadata } = req.body || {};

    // Build dynamic update query based on what's provided
    const updates = [];
    const values = [];
    let paramIndex = 1;

    // Support updating message content (for agent-side persistence)
    if (content !== undefined) {
      updates.push(`content = $${paramIndex}`);
      values.push(content);
      paramIndex++;
    }

    if (metadata !== undefined) {
      // Merge new metadata with existing
      updates.push(`metadata = COALESCE(metadata, '{}') || $${paramIndex}::jsonb`);
      values.push(JSON.stringify(metadata));
      paramIndex++;
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No updates provided' });
    }

    values.push(threadId, messageId);

    const result = await pool.query(
      `UPDATE chat_messages
          SET ${updates.join(', ')}
        WHERE thread_id = $${paramIndex} AND id = $${paramIndex + 1}
        RETURNING id,
                  thread_id AS "threadId",
                  role,
                  content,
                  metadata,
                  created_at AS "createdAt"`,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Message not found' });
    }

    // Update thread's updated_at to keep list sorted correctly
    await pool.query(
      `UPDATE chat_threads
          SET updated_at = NOW()
        WHERE id = $1`,
      [threadId]
    );

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

export default router;

