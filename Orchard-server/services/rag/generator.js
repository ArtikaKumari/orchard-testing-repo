// services/rag/generator.js
// Answer generation using VLM with retrieved context

import { chatCompletion, createMultimodalMessage, createTextMessage } from '../openrouter/client.js';
import { MODEL_CONFIG } from '../../config/models.js';
import { buildCitations } from './retriever.js';
import { loadImageAsBase64 } from '../storage/index.js';

/**
 * Generate answer to query using retrieved chunks and VLM
 * @param {string} query - User query
 * @param {Object} retrievedChunks - Retrieved text chunks and images
 * @returns {Promise<Object>} - Answer with citations
 */
export async function generateAnswer(query, retrievedChunks) {
  console.log(`🤖 Generating answer for query: "${query}"`);

  // Build text context from retrieved chunks
  const context = retrievedChunks.textChunks
    .map((chunk, idx) => {
      const pages = chunk.provenance?.pages || [];
      const pageStr = pages.length > 0 ? `[Page ${pages.join(', ')}]` : '[Unknown page]';
      return `${pageStr}\n${chunk.text}`;
    })
    .join('\n\n---\n\n');

  // Extract images (if any)
  const images = retrievedChunks.images || [];
  const imageDescriptions = images
    .map((img, idx) => `Image ${idx + 1} (Page ${img.page_number}): ${img.description}`)
    .join('\n');

  // Build prompt
  const systemPrompt = `You are a medical document analysis assistant. You have been provided with relevant excerpts from medical documents and related images. Your task is to answer the user's question accurately based on the provided context.

Guidelines:
- Only use information from the provided context
- Cite page numbers when referencing specific information
- If the context doesn't contain enough information, say so
- Be precise and thorough in medical terminology
- If images are relevant, reference them in your answer`;

  const userPrompt = `Context from documents:

${context}

${imageDescriptions ? `\nRelevant images:\n${imageDescriptions}` : ''}

Question: ${query}

Answer:`;

  const imageData = await buildImagePayloads(images);

  try {
    let response;

    if (imageData.length > 0 && images.length > 0) {
      // Multimodal request with images
      console.log(`  Using multimodal mode with ${imageData.length} images`);
      
      const messages = [
        createTextMessage(systemPrompt, 'system'),
        createMultimodalMessage(userPrompt, imageData)
      ];

      response = await chatCompletion({
        model: MODEL_CONFIG.vlm.model,
        messages,
        temperature: 0.3,
        maxTokens: 2000
      });
    } else {
      // Text-only request
      console.log(`  Using text-only mode`);
      
      const messages = [
        createTextMessage(systemPrompt, 'system'),
        createTextMessage(userPrompt, 'user')
      ];

      response = await chatCompletion({
        model: MODEL_CONFIG.vlm.model,
        messages,
        temperature: 0.3,
        maxTokens: 2000
      });
    }

    const answer = response.choices[0].message.content;
    console.log(`✓ Answer generated (${answer.length} chars)`);

    // Build citations
    const citations = buildCitations(retrievedChunks.textChunks);

    return {
      answer,
      citations,
      model: MODEL_CONFIG.vlm.model,
      contextLength: context.length,
      imagesUsed: imageData.length
    };

  } catch (error) {
    console.error('Error generating answer:', error);
    
    // Fallback: return context without VLM generation
    return {
      answer: `Error generating answer: ${error.message}\n\nRelevant context:\n${context.substring(0, 1000)}...`,
      citations: buildCitations(retrievedChunks.textChunks),
      model: MODEL_CONFIG.vlm.model,
      error: error.message
    };
  }
}

export default {
  generateAnswer
};

async function buildImagePayloads(images) {
  if (!images || images.length === 0) {
    return [];
  }

  const candidates = images
    .filter((img) => img.storage_path)
    .slice(0, 3);

  const payloads = await Promise.all(
    candidates.map(async (img) => {
      try {
        const base64 = await loadImageAsBase64(img.storage_path);
        if (!base64) {
          return null;
        }
        return `data:image/png;base64,${base64}`;
      } catch (error) {
        console.error(`  Unable to load image ${img.id || ''}: ${error.message}`);
        return null;
      }
    })
  );

  return payloads.filter(Boolean);
}
