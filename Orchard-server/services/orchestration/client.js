// services/orchestration/client.js
// HTTP client for the orchestration service (Docling 2.61 pipeline)

import axios from 'axios';
import FormData from 'form-data';
import fs from 'fs';
import dotenv from 'dotenv';

dotenv.config();

const ORCHESTRATION_SERVICE_URL =
  process.env.ORCHESTRATION_SERVICE_URL || 'http://localhost:8001';
const ORCHESTRATION_TIMEOUT_MS = parseInt(
  process.env.ORCHESTRATION_TIMEOUT_MS || '7200000',
  10
);

function ensurePdfExists(pdfPath) {
  if (!fs.existsSync(pdfPath)) {
    throw new Error(`PDF file not found: ${pdfPath}`);
  }
}

export async function parseDocument(pdfPath) {
  ensurePdfExists(pdfPath);
  try {
    const formData = new FormData();
    formData.append('file', fs.createReadStream(pdfPath));

    const response = await axios.post(
      `${ORCHESTRATION_SERVICE_URL}/process/parse`,
      formData,
      {
        headers: {
          ...formData.getHeaders(),
        },
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
        timeout: ORCHESTRATION_TIMEOUT_MS,
      }
    );

    return response.data;
  } catch (error) {
    const detail = error.response?.data?.detail || error.message;
    console.error('Orchestration parse error:', detail);
    throw new Error(`Orchestration parse failed: ${detail}`);
  }
}

export async function enrich(jobId) {
  try {
    const response = await axios.post(
      `${ORCHESTRATION_SERVICE_URL}/process/enrich`,
      { job_id: jobId },
      { timeout: ORCHESTRATION_TIMEOUT_MS }
    );
    return response.data;
  } catch (error) {
    const detail = error.response?.data?.detail || error.message;
    console.error('Orchestration enrich error:', detail);
    throw new Error(`Orchestration enrich failed: ${detail}`);
  }
}

export async function chunk(jobId, options = {}) {
  const payload = {
    job_id: jobId,
  };
  if (options.maxTokens) {
    payload.max_tokens = options.maxTokens;
  }

  try {
    const response = await axios.post(
      `${ORCHESTRATION_SERVICE_URL}/process/chunk`,
      payload,
      { timeout: ORCHESTRATION_TIMEOUT_MS }
    );
    return response.data;
  } catch (error) {
    const detail = error.response?.data?.detail || error.message;
    console.error('Orchestration chunk error:', detail);
    throw new Error(`Orchestration chunk failed: ${detail}`);
  }
}

export async function jobStatus(jobId) {
  try {
    const response = await axios.get(
      `${ORCHESTRATION_SERVICE_URL}/process/${jobId}/status`,
      { timeout: 10000 }
    );
    return response.data;
  } catch (error) {
    const detail = error.response?.data?.detail || error.message;
    throw new Error(`Failed to fetch orchestration job status: ${detail}`);
  }
}

export async function cleanup(jobId) {
  try {
    await axios.delete(`${ORCHESTRATION_SERVICE_URL}/process/${jobId}`, {
      timeout: 10000,
    });
  } catch (error) {
    const detail = error.response?.data?.detail || error.message;
    console.warn(`Failed to cleanup orchestration job ${jobId}: ${detail}`);
  }
}

export async function processDocumentStaged(pdfPath, options = {}) {
  const maxTokens = options.maxTokens || 512;
  const parseResponse = await parseDocument(pdfPath);
  const jobId = parseResponse.job_id;

  try {
    const enrichResponse = await enrich(jobId);
    const chunkResponse = await chunk(jobId, { maxTokens });
    return {
      jobId,
      parse: parseResponse,
      enrich: enrichResponse,
      chunk: chunkResponse,
    };
  } catch (error) {
    await cleanup(jobId);
    throw error;
  }
}

export async function healthCheck() {
  try {
    const response = await axios.get(`${ORCHESTRATION_SERVICE_URL}/health`, {
      timeout: 5000,
    });
    return response.status === 200;
  } catch (error) {
    console.error('Orchestration health check failed:', error.message);
    return false;
  }
}

export default {
  parseDocument,
  enrich,
  chunk,
  jobStatus,
  cleanup,
  processDocumentStaged,
  healthCheck,
};