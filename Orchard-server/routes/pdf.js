// routes/pdf.js
// PDF file serving for client-side rendering

import express from 'express';
import { pipeline } from 'stream/promises';
import pool from '../config/database.js';
import fs from 'fs';
import path from 'path';
import { loadFileStream } from '../services/storage/index.js';

const router = express.Router();

/**
 * GET /api/pdf/:id
 * Serve original PDF file for browser viewing
 * Supports both local filesystem and S3/Azure Blob storage
 */
router.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;

    // Get document from database
    const result = await pool.query(
      'SELECT id, filename, storage_path FROM documents WHERE id = $1',
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const document = result.rows[0];
    const filePath = document.storage_path;

    // Set headers for inline PDF display in browser
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${document.filename}"`);
    res.setHeader('Cache-Control', 'public, max-age=3600'); // Cache for 1 hour

    // Handle S3/Azure Blob storage paths
    if (filePath && filePath.startsWith('s3://')) {
      const stream = await loadFileStream(filePath);
      if (!stream) {
        console.error(`PDF file not found in S3: ${filePath}`);
        return res.status(404).json({ error: 'PDF file not found in storage' });
      }

      await pipeline(stream, res);
      return;
    }

    // Local filesystem
    if (!fs.existsSync(filePath)) {
      console.error(`PDF file not found at path: ${filePath}`);
      return res.status(404).json({ error: 'PDF file not found on disk' });
    }

    // Stream the file
    const fileStream = fs.createReadStream(filePath);
    fileStream.pipe(res);

    fileStream.on('error', (error) => {
      console.error('Error streaming PDF:', error);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Error streaming PDF file' });
      }
    });

  } catch (error) {
    console.error('PDF serving error:', error);
    next(error);
  }
});

export default router;

