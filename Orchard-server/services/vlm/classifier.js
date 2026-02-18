// services/vlm/classifier.js
// VLM-based image classification and handwriting extraction

import { chatCompletion, createMultimodalMessage } from '../openrouter/client.js';
import { MODEL_CONFIG } from '../../config/models.js';

/**
 * Classify an image using VLM
 * @param {string} imageBase64 - Base64-encoded image data
 * @param {string} context - Optional text context around the image
 * @returns {Promise<Object>} - Classification result
 */
export async function classifyImage(imageBase64, context = '') {
  const prompt = `You are analyzing an image extracted from a medical document.

${context ? `Context: ${context}\n` : ''}
Please classify this image into ONE of the following categories:
1. printed_text - Printed text that should be OCR'd
2. handwriting - Handwritten text that requires VLM extraction
3. chart - Chart or graph (embed as image for multimodal RAG)
4. diagram - Diagram or illustration (embed as image)
5. photo - Photograph (embed as image)
6. signature - Signature (metadata only, low priority for RAG)
7. mixed - Contains both text and graphics

Respond ONLY with a JSON object in this exact format:
{
  "classification": "<one of the categories above>",
  "confidence": <0-1>,
  "shouldOCR": <true/false>,
  "isHandwriting": <true/false>,
  "description": "<brief description of image content>"
}`;

  try {
    const message = createMultimodalMessage(prompt, [imageBase64]);
    
    const response = await chatCompletion({
      model: MODEL_CONFIG.vlm.model,
      messages: [message],
      temperature: 0.1, // Low temperature for consistent classification
      maxTokens: 500
    });

    const content = response.choices[0].message.content;
    
    // Extract JSON from response (handle cases where model adds extra text)
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('No JSON found in VLM response');
    }

    const classification = JSON.parse(jsonMatch[0]);
    
    return {
      classification: classification.classification || 'unknown',
      confidence: classification.confidence || 0,
      shouldOCR: classification.shouldOCR || false,
      isHandwriting: classification.isHandwriting || false,
      description: classification.description || ''
    };
  } catch (error) {
    console.error('Error classifying image:', error);
    // Fallback: assume it's a diagram/chart (safe default for medical documents)
    return {
      classification: 'diagram',
      confidence: 0,
      shouldOCR: false,
      isHandwriting: false,
      description: 'Classification failed, defaulted to diagram',
      error: error.message
    };
  }
}

/**
 * Extract handwritten text from an image using VLM
 * @param {string} imageBase64 - Base64-encoded image data
 * @param {string} context - Optional context
 * @returns {Promise<string>} - Extracted text
 */
export async function extractHandwriting(imageBase64, context = '') {
  const prompt = `You are extracting handwritten text from a medical document.

${context ? `Context: ${context}\n` : ''}
Please transcribe ALL handwritten text you see in this image.
- Maintain the original layout and structure as much as possible
- If text is unclear, indicate with [unclear]
- If you see abbreviations common in medical notes, preserve them
- Be precise and thorough

Transcription:`;

  try {
    const message = createMultimodalMessage(prompt, [imageBase64]);
    
    const response = await chatCompletion({
      model: MODEL_CONFIG.vlm.model,
      messages: [message],
      temperature: 0.1, // Low temperature for accuracy
      maxTokens: 2000
    });

    return response.choices[0].message.content.trim();
  } catch (error) {
    console.error('Error extracting handwriting:', error);
    return `[Handwriting extraction failed: ${error.message}]`;
  }
}

/**
 * Get a description of an image for RAG context
 * @param {string} imageBase64 - Base64-encoded image data
 * @returns {Promise<string>} - Image description
 */
export async function describeImage(imageBase64) {
  const prompt = `Describe this medical document image in 1-2 sentences. Focus on key medical information, findings, or data visible in the image.`;

  try {
    const message = createMultimodalMessage(prompt, [imageBase64]);
    
    const response = await chatCompletion({
      model: MODEL_CONFIG.vlm.model,
      messages: [message],
      temperature: 0.3,
      maxTokens: 200
    });

    return response.choices[0].message.content.trim();
  } catch (error) {
    console.error('Error describing image:', error);
    return 'Image description unavailable';
  }
}

export default {
  classifyImage,
  extractHandwriting,
  describeImage
};

