import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const fsp = fs.promises;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadDir = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '../../uploads'));
const artifactsRoot = path.resolve(
  process.env.DOCUMENT_ARTIFACTS_ROOT ||
    process.env.UPLOAD_DIR ||
    path.join(process.cwd(), 'uploads')
);

export function getDocumentStorageRoot(storageRoot) {
  if (!storageRoot) return null;
  if (path.isAbsolute(storageRoot)) {
    return storageRoot;
  }
  return path.join(uploadDir, storageRoot);
}

export function resolveAssetAbsolutePath(storagePath) {
  if (!storagePath) return null;
  if (path.isAbsolute(storagePath)) {
    return storagePath;
  }
  const absolute = path.resolve(artifactsRoot, storagePath);
  if (!absolute.startsWith(artifactsRoot)) {
    throw new Error('Invalid asset path');
  }
  return absolute;
}

function isSubPath(parent, child) {
  if (!parent || !child) return false;
  const normalisedParent = path.resolve(parent);
  const normalisedChild = path.resolve(child);
  return (
    normalisedChild === normalisedParent ||
    normalisedChild.startsWith(`${normalisedParent}${path.sep}`)
  );
}

export async function cleanupDocumentStorage({
  storageRoot,
  ragAssetPaths = [],
  taskOutputPaths = [],
}) {
  const summary = {
    storageRootPath: null,
    storageRootRemoved: false,
    storageRootError: null,
    ragAssetFilesRemoved: 0,
    ragAssetSkipped: 0,
    ragAssetErrors: [],
    taskOutputFilesRemoved: 0,
    taskOutputSkipped: 0,
    taskOutputErrors: [],
  };

  const seenPaths = new Set();
  let resolvedDocumentDir = null;

  if (storageRoot) {
    const documentDir = getDocumentStorageRoot(storageRoot);
    if (documentDir) {
      summary.storageRootPath = documentDir;
      resolvedDocumentDir = path.resolve(documentDir);
      try {
        await fsp.rm(resolvedDocumentDir, { recursive: true, force: true });
        summary.storageRootRemoved = true;
        seenPaths.add(resolvedDocumentDir);
      } catch (error) {
        summary.storageRootError = error.message;
      }
    }
  }

  const attemptRemoval = async (rawPath, bucket) => {
    if (!rawPath) return;
    if (typeof rawPath !== 'string') return;
    if (rawPath.startsWith('s3://')) {
      summary[`${bucket}Skipped`] += 1;
      return;
    }

    let absolutePath;
    try {
      absolutePath = resolveAssetAbsolutePath(rawPath);
    } catch (error) {
      summary[`${bucket}Errors`].push({ path: rawPath, error: error.message });
      return;
    }

    if (!absolutePath) return;

    const resolvedPath = path.resolve(absolutePath);
    if (seenPaths.has(resolvedPath)) {
      return;
    }

    if (
      summary.storageRootRemoved &&
      resolvedDocumentDir &&
      isSubPath(resolvedDocumentDir, resolvedPath)
    ) {
      seenPaths.add(resolvedPath);
      return;
    }

    try {
      await fsp.rm(resolvedPath, { recursive: true, force: true });
      summary[`${bucket}FilesRemoved`] += 1;
      seenPaths.add(resolvedPath);
    } catch (error) {
      summary[`${bucket}Errors`].push({ path: resolvedPath, error: error.message });
    }
  };

  for (const rawPath of ragAssetPaths) {
    await attemptRemoval(rawPath, 'ragAsset');
  }

  for (const rawPath of taskOutputPaths) {
    await attemptRemoval(rawPath, 'taskOutput');
  }

  return summary;
}
