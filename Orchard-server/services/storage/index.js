// services/storage/index.js
// Unified interface for saving/loading assets across local or S3-compatible storage
// Supports Azure Blob Storage via S3-compatible API

import fs from 'fs';
import path from 'path';
import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';

const provider = (process.env.FILE_STORAGE_PROVIDER || 'local').toLowerCase();
const defaultRoot = process.env.FILE_STORAGE_ROOT || process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads');
const localRoot = path.isAbsolute(defaultRoot) ? defaultRoot : path.resolve(process.cwd(), defaultRoot);

if (provider === 'local') {
  fs.mkdirSync(localRoot, { recursive: true });
}

let s3Client = null;
let s3Bucket = null;

if (provider === 's3') {
  const missingVars = ['S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'].filter(
    (key) => !process.env[key]
  );

  if (missingVars.length > 0) {
    console.warn(`S3 storage selected but missing env vars: ${missingVars.join(', ')}`);
  } else {
    s3Client = new S3Client({
      region: process.env.S3_REGION || 'us-east-1',
      endpoint: process.env.S3_ENDPOINT,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID,
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY
      }
    });
    s3Bucket = process.env.S3_BUCKET;
    console.log(`✓ S3 storage configured (bucket: ${s3Bucket})`);
  }
}

/**
 * Check if storage is configured for S3/Azure Blob
 */
export function isS3Enabled() {
  return provider === 's3' && s3Client !== null;
}

/**
 * Get the storage provider type
 */
export function getStorageProvider() {
  return provider;
}

function buildObjectKey(documentId, pageNumber, imageIndex, extension) {
  const safeExt = extension.startsWith('.') ? extension.slice(1) : extension;
  const prefix = process.env.S3_PREFIX || 'documents';
  return `${prefix}/${documentId}/page-${pageNumber}/img-${imageIndex}-${Date.now()}.${safeExt}`;
}

export async function saveImageBuffer({
  buffer,
  documentId,
  pageNumber = 0,
  imageIndex = 0,
  contentType = 'image/png',
  extension = 'png'
}) {
  if (!Buffer.isBuffer(buffer)) {
    throw new Error('saveImageBuffer requires a Buffer');
  }

  if (provider === 's3') {
    if (!s3Client) {
      throw new Error('S3 client not configured. Check FILE_STORAGE_PROVIDER and S3_* env vars.');
    }
    const bucket = process.env.S3_BUCKET;
    const key = buildObjectKey(documentId, pageNumber, imageIndex, extension);

    await s3Client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType
      })
    );

    return `s3://${bucket}/${key}`;
  }

  const dir = path.join(localRoot, documentId, `page-${pageNumber}`);
  await fs.promises.mkdir(dir, { recursive: true });
  const filename = `img-${imageIndex}-${Date.now()}.${extension}`;
  const filePath = path.join(dir, filename);

  await fs.promises.writeFile(filePath, buffer);
  return filePath;
}

function parseS3Path(storagePath) {
  const match = storagePath.match(/^s3:\/\/([^/]+)\/(.+)$/);
  if (!match) {
    throw new Error(`Invalid S3 path: ${storagePath}`);
  }
  return { bucket: match[1], key: match[2] };
}

async function streamToBuffer(stream) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    stream.on('data', (chunk) => chunks.push(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

export async function loadImageAsBase64(storagePath) {
  if (!storagePath) {
    return null;
  }

  if (storagePath.startsWith('s3://')) {
    if (!s3Client) {
      throw new Error('Cannot read S3 object without S3 client configuration');
    }
    const { bucket, key } = parseS3Path(storagePath);
    const response = await s3Client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key
      })
    );
    const buffer = await streamToBuffer(response.Body);
    return buffer.toString('base64');
  }

  const targetPath = path.isAbsolute(storagePath)
    ? storagePath
    : path.join(localRoot, storagePath);
  const buffer = await fs.promises.readFile(targetPath);
  return buffer.toString('base64');
}

/**
 * Save a file buffer to storage (local or S3)
 * Returns the storage path (local path or s3:// URI)
 */
export async function saveFile({
  buffer,
  key,
  contentType = 'application/octet-stream'
}) {
  if (!Buffer.isBuffer(buffer)) {
    throw new Error('saveFile requires a Buffer');
  }

  if (provider === 's3') {
    if (!s3Client) {
      throw new Error('S3 client not configured. Check FILE_STORAGE_PROVIDER and S3_* env vars.');
    }

    await s3Client.send(
      new PutObjectCommand({
        Bucket: s3Bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType
      })
    );

    return `s3://${s3Bucket}/${key}`;
  }

  // Local storage
  const filePath = path.join(localRoot, key);
  const dir = path.dirname(filePath);
  await fs.promises.mkdir(dir, { recursive: true });
  await fs.promises.writeFile(filePath, buffer);
  return filePath;
}

/**
 * Load a file as a readable stream
 * Useful for streaming files to HTTP responses
 */
export async function loadFileStream(storagePath) {
  if (!storagePath) {
    return null;
  }

  if (storagePath.startsWith('s3://')) {
    if (!s3Client) {
      throw new Error('Cannot read S3 object without S3 client configuration');
    }
    const { bucket, key } = parseS3Path(storagePath);
    const response = await s3Client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key
      })
    );
    return response.Body;
  }

  // Local file
  const targetPath = path.isAbsolute(storagePath)
    ? storagePath
    : path.join(localRoot, storagePath);

  if (!fs.existsSync(targetPath)) {
    return null;
  }

  return fs.createReadStream(targetPath);
}

/**
 * Load a file as a buffer
 */
export async function loadFile(storagePath) {
  if (!storagePath) {
    return null;
  }

  if (storagePath.startsWith('s3://')) {
    if (!s3Client) {
      throw new Error('Cannot read S3 object without S3 client configuration');
    }
    const { bucket, key } = parseS3Path(storagePath);
    const response = await s3Client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key
      })
    );
    return streamToBuffer(response.Body);
  }

  const targetPath = path.isAbsolute(storagePath)
    ? storagePath
    : path.join(localRoot, storagePath);

  if (!fs.existsSync(targetPath)) {
    return null;
  }

  return fs.promises.readFile(targetPath);
}

/**
 * Check if a file exists in storage
 */
export async function fileExists(storagePath) {
  if (!storagePath) {
    return false;
  }

  if (storagePath.startsWith('s3://')) {
    if (!s3Client) {
      return false;
    }
    try {
      const { bucket, key } = parseS3Path(storagePath);
      await s3Client.send(
        new HeadObjectCommand({
          Bucket: bucket,
          Key: key
        })
      );
      return true;
    } catch (error) {
      if (error.name === 'NotFound' || error.$metadata?.httpStatusCode === 404) {
        return false;
      }
      throw error;
    }
  }

  const targetPath = path.isAbsolute(storagePath)
    ? storagePath
    : path.join(localRoot, storagePath);
  return fs.existsSync(targetPath);
}

/**
 * Get the local root directory (for local storage mode)
 */
export function getLocalRoot() {
  return localRoot;
}

export default {
  saveImageBuffer,
  loadImageAsBase64,
  saveFile,
  loadFile,
  loadFileStream,
  fileExists,
  isS3Enabled,
  getStorageProvider,
  getLocalRoot
};
