// services/openrouter/client.js
// OpenRouter API client for VLM calls

import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

const OPENROUTER_BASE_URL = process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1';
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;

if (!OPENROUTER_API_KEY) {
  console.warn('Warning: OPENROUTER_API_KEY not set in environment');
}

/**
 * Call OpenRouter chat completion API with vision support
 * @param {Object} options - Chat options
 * @param {string} options.model - Model identifier (e.g., 'qwen/qwen-2-vl-72b-instruct')
 * @param {Array} options.messages - Array of message objects
 * @param {number} options.temperature - Temperature (default 0.7)
 * @param {number} options.maxTokens - Max tokens to generate (omit to let model use its default)
 * @param {boolean} options.jsonMode - If true, request JSON object response format
 * @returns {Promise<Object>} - Response from OpenRouter
 */
export async function chatCompletion({ model, messages, temperature = 0.7, maxTokens, jsonMode = false }) {
  try {
    const body = {
      model,
      messages,
      temperature,
    };

    // Only set max_tokens if explicitly provided - reasoning models need full budget
    if (maxTokens !== undefined) {
      body.max_tokens = maxTokens;
    }

    if (jsonMode) {
      body.response_format = { type: 'json_object' };
    }

    const response = await axios.post(
      `${OPENROUTER_BASE_URL}/chat/completions`,
      body,
      {
        headers: {
          'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'http://localhost:3000', // Optional: for OpenRouter analytics
          'X-Title': 'Orchard' // Optional: for OpenRouter analytics
        }
      }
    );

    return response.data;
  } catch (error) {
    console.error('OpenRouter API Error:', error.response?.data || error.message);
    throw new Error(`OpenRouter API call failed: ${error.response?.data?.error?.message || error.message}`);
  }
}

/**
 * Create a multimodal message with text and images
 * @param {string} text - Text content
 * @param {Array<string>} images - Array of base64-encoded images (with data:image prefix)
 * @returns {Object} - Message object for OpenRouter
 */
export function createMultimodalMessage(text, images = []) {
  const content = [
    { type: 'text', text }
  ];

  // Add images
  images.forEach(imageData => {
    // Ensure image has proper data URL format
    const imageUrl = imageData.startsWith('data:') 
      ? imageData 
      : `data:image/png;base64,${imageData}`;
    
    content.push({
      type: 'image_url',
      image_url: { url: imageUrl }
    });
  });

  return {
    role: 'user',
    content
  };
}

/**
 * Simple text-only message
 * @param {string} text - Text content
 * @param {string} role - Message role (default 'user')
 * @returns {Object} - Message object
 */
export function createTextMessage(text, role = 'user') {
  return {
    role,
    content: text
  };
}

export default {
  chatCompletion,
  createMultimodalMessage,
  createTextMessage
};

