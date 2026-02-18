// services/embeddings/index.js
// Dual embedding generation (text + vision)

import axios from 'axios';
import { MODEL_CONFIG } from '../../config/models.js';
import dotenv from 'dotenv';

dotenv.config();

/**
 * Generate text embedding using OpenAI's embedding API
 * @param {string} text - Text to embed
 * @returns {Promise<Array<number>>} - Embedding vector
 */
export async function embedText(text) {
  if (!text || text.trim().length === 0) {
    throw new Error('Text is required for embedding');
  }

  const apiKey = process.env.TEXT_EMBEDDING_API_KEY;
  if (!apiKey) {
    throw new Error('TEXT_EMBEDDING_API_KEY not set');
  }

  try {
    const response = await axios.post(
      'https://api.openai.com/v1/embeddings',
      {
        model: MODEL_CONFIG.textEmbedding.model,
        input: text,
        encoding_format: 'float'
      },
      {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        }
      }
    );

    const embedding = response.data.data[0].embedding;
    
    // Verify dimension
    if (embedding.length !== MODEL_CONFIG.textEmbedding.dimension) {
      console.warn(`Expected dimension ${MODEL_CONFIG.textEmbedding.dimension}, got ${embedding.length}`);
    }

    return embedding;
  } catch (error) {
    console.error('Error generating text embedding:', error.response?.data || error.message);
    throw new Error(`Text embedding failed: ${error.response?.data?.error?.message || error.message}`);
  }
}

/**
 * Generate vision embedding using CLIP model
 * Note: This is a placeholder. In production, you would:
 * 1. Use a HuggingFace Inference API endpoint
 * 2. Run a local CLIP model
 * 3. Use a dedicated vision embedding service
 * 
 * For now, we'll use a simple approach with OpenAI's CLIP via HuggingFace
 * @param {string} imageBase64 - Base64-encoded image
 * @returns {Promise<Array<number>>} - Embedding vector
 */
export async function embedImage(imageBase64) {
  if (!imageBase64) {
    throw new Error('Image data (base64) is required for vision embeddings');
  }

  const provider = (process.env.VISION_EMBEDDING_PROVIDER || MODEL_CONFIG.visionEmbedding.provider || 'huggingface').toLowerCase();

  switch (provider) {
    case 'huggingface':
      return embedImageWithHuggingFace(imageBase64);
    case 'none':
    case 'disabled':
      console.warn('Vision embedding provider disabled; skipping image vector generation');
      return null;
    default:
      throw new Error(`Unsupported vision embedding provider: ${provider}`);
  }
}

/**
 * Batch embed multiple texts
 * @param {Array<string>} texts - Array of texts to embed
 * @returns {Promise<Array<Array<number>>>} - Array of embedding vectors
 */
export async function embedTextBatch(texts) {
  if (!texts || texts.length === 0) {
    return [];
  }

  const apiKey = process.env.TEXT_EMBEDDING_API_KEY;
  if (!apiKey) {
    throw new Error('TEXT_EMBEDDING_API_KEY not set');
  }

  try {
    const response = await axios.post(
      'https://api.openai.com/v1/embeddings',
      {
        model: MODEL_CONFIG.textEmbedding.model,
        input: texts,
        encoding_format: 'float'
      },
      {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        }
      }
    );

    return response.data.data.map(item => item.embedding);
  } catch (error) {
    console.error('Error generating batch text embeddings:', error.response?.data || error.message);
    throw new Error(`Batch text embedding failed: ${error.response?.data?.error?.message || error.message}`);
  }
}

/**
 * Normalize a vector (useful for cosine similarity)
 * @param {Array<number>} vector - Input vector
 * @returns {Array<number>} - Normalized vector
 */
export function normalizeVector(vector) {
  const magnitude = Math.sqrt(vector.reduce((sum, val) => sum + val * val, 0));
  if (magnitude === 0) return vector;
  return vector.map(val => val / magnitude);
}

async function embedImageWithHuggingFace(imageBase64) {
  const apiKey = process.env.VISION_EMBEDDING_API_KEY;
  if (!apiKey) {
    console.warn('VISION_EMBEDDING_API_KEY not set; skipping vision embeddings');
    return null;
  }

  const modelId = process.env.VISION_EMBEDDING_MODEL || MODEL_CONFIG.visionEmbedding.model;
  const endpoint =
    process.env.VISION_EMBEDDING_API_URL ||
    `https://api-inference.huggingface.co/models/${modelId}`;

  const buffer = Buffer.from(imageBase64, 'base64');
  const response = await axios.post(endpoint, buffer, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/octet-stream',
      Accept: 'application/json'
    },
    timeout: 60000
  });

  let embedding = response.data;

  if (Array.isArray(embedding) && Array.isArray(embedding[0])) {
    embedding = embedding[0];
  }

  if (!Array.isArray(embedding)) {
    throw new Error('Unexpected response format from vision embedding provider');
  }

  const normalized = normalizeVector(embedding);
  const dimension = MODEL_CONFIG.visionEmbedding.dimension;

  if (normalized.length > dimension) {
    return normalized.slice(0, dimension);
  }

  if (normalized.length < dimension) {
    return normalized.concat(new Array(dimension - normalized.length).fill(0));
  }

  return normalized;
}

export default {
  embedText,
  embedImage,
  embedTextBatch,
  normalizeVector
};
