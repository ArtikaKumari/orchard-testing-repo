import fs from 'fs';
import path from 'path';
import { pipeline } from 'stream/promises';

import pool from '../../../config/database.js';
import { getRagAsset, getDocumentStorageInfo } from '../../../services/documents/repository.js';
import {
  getDocumentStorageRoot,
  resolveAssetAbsolutePath,
} from '../../../services/documents/storage-cleanup.js';
import { loadFileStream } from '../../../services/storage/index.js';

export async function getDocumentFile(req, res, next) {
  try {
    const { documentId } = req.params;
    const storageInfo = await getDocumentStorageInfo(pool, documentId);
    if (!storageInfo) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const { original_filename: originalFilename, storage_root: storageRoot, metadata } = storageInfo;

    if (storageRoot && storageRoot.startsWith('s3://')) {
      const s3Path = `${storageRoot}/source/${originalFilename}`;
      const stream = await loadFileStream(s3Path);
      if (!stream) {
        return res.status(404).json({ error: 'PDF file not found in storage' });
      }
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${originalFilename}"`);
      res.setHeader('Access-Control-Allow-Origin', '*');
      await pipeline(stream, res);
      return;
    }

    // Use ragorch jobId to find the correct file path
    const ragorchJobId = metadata?.ragorch?.jobId;
    if (!ragorchJobId) {
      return res.status(404).json({ error: 'Document has no ragorch job ID in metadata' });
    }

    const fileStorageRoot = process.env.FILE_STORAGE_ROOT || '/data/ragorch';
    const sourcePath = path.join(fileStorageRoot, 'jobs', ragorchJobId, 'input.pdf');

    if (!fs.existsSync(sourcePath)) {
      return res.status(404).json({ error: 'PDF file not found on disk' });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${originalFilename}"`);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.sendFile(sourcePath);
  } catch (error) {
    next(error);
  }
}

export async function downloadDocumentAsset(req, res, next) {
  try {
    const { documentId, assetId } = req.params;
    const asset = await getRagAsset(pool, { documentId, assetId });
    if (!asset) {
      return res.status(404).json({ error: 'Asset not found' });
    }

    if (asset.storagePath && asset.storagePath.startsWith('s3://')) {
      const stream = await loadFileStream(asset.storagePath);
      if (!stream) {
        return res.status(404).json({ error: 'Asset file not found in storage' });
      }

      const filename = asset.storagePath.split('/').pop();
      if (asset.mimeType) {
        res.setHeader('Content-Type', asset.mimeType);
      }
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      await pipeline(stream, res);
      return;
    }

    let absolutePath;
    try {
      absolutePath = resolveAssetAbsolutePath(asset.storagePath);
    } catch {
      return res.status(400).json({ error: 'Invalid asset path' });
    }

    if (!absolutePath || !fs.existsSync(absolutePath)) {
      return res.status(404).json({ error: 'Asset file not found' });
    }

    const filename = path.basename(absolutePath);
    if (asset.mimeType) {
      res.setHeader('Content-Type', asset.mimeType);
    }
    res.download(absolutePath, filename, (error) => {
      if (error && !res.headersSent) {
        next(error);
      }
    });
  } catch (error) {
    next(error);
  }
}
