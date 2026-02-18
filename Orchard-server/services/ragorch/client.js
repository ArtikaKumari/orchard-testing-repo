import axios from 'axios';
import FormData from 'form-data';
import fs from 'fs';
import dotenv from 'dotenv';

dotenv.config();

const RAGORCH_SERVICE_URL =
  process.env.RAGORCH_SERVICE_URL || 'http://localhost:8002';
const RAGORCH_CALLBACK_URL =
  process.env.RAGORCH_CALLBACK_URL || 'http://localhost:3000/api/ragorch/callback';
const RAGORCH_TIMEOUT_MS = parseInt(
  process.env.RAGORCH_TIMEOUT_MS || '7200000',
  10
);

function ensurePdfExists(pdfPath) {
  if (!fs.existsSync(pdfPath)) {
    throw new Error(`PDF file not found: ${pdfPath}`);
  }
}

export async function submitDocument(pdfPath, { documentId, maxPages, metadata } = {}) {
  ensurePdfExists(pdfPath);

  const formData = new FormData();
  formData.append('file', fs.createReadStream(pdfPath));
  const metadataPayload = {
    ...(metadata || {}),
  };

  if (documentId) {
    metadataPayload.document_id = String(documentId);
  }

  if (Object.keys(metadataPayload).length > 0) {
    formData.append('metadata', JSON.stringify(metadataPayload));
  }

  if (documentId) {
    formData.append(
      'callback_url',
      `${RAGORCH_CALLBACK_URL}?documentId=${encodeURIComponent(documentId)}`
    );
  }

  if (maxPages) {
    formData.append('max_pages', String(maxPages));
  }

  try {
    const response = await axios.post(`${RAGORCH_SERVICE_URL}/process`, formData, {
      headers: {
        ...formData.getHeaders(),
      },
      maxContentLength: Infinity,
      maxBodyLength: Infinity,
      timeout: RAGORCH_TIMEOUT_MS,
    });
    return response.data;
  } catch (error) {
    const detail = error.response?.data?.detail || error.message;
    console.error('RAGorch submit error:', detail);
    throw new Error(`RAGorch submit failed: ${detail}`);
  }
}

export async function getJobStatus(jobId) {
  try {
    const response = await axios.get(`${RAGORCH_SERVICE_URL}/jobs/${jobId}/status`, {
      timeout: 10000,
    });
    return response.data;
  } catch (error) {
    const detail = error.response?.data?.detail || error.message;
    throw new Error(`Failed to fetch RAGorch job status: ${detail}`);
  }
}

export async function getJobResult(jobId) {
  try {
    const response = await axios.get(`${RAGORCH_SERVICE_URL}/jobs/${jobId}/result`, {
      timeout: RAGORCH_TIMEOUT_MS,
    });
    return response.data;
  } catch (error) {
    const detail = error.response?.data?.detail || error.message;
    throw new Error(`Failed to fetch RAGorch job result: ${detail}`);
  }
}

export async function healthCheck() {
  try {
    const response = await axios.get(`${RAGORCH_SERVICE_URL}/health`, {
      timeout: 5000,
    });
    return response.status === 200;
  } catch (error) {
    console.error('RAGorch health check failed:', error.message);
    return false;
  }
}

export default {
  submitDocument,
  getJobStatus,
  getJobResult,
  healthCheck,
};
