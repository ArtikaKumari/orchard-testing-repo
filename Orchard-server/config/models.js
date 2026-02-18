// config/models.js
// Model configuration from research phase

export const MODEL_CONFIG = {
  // VLM for image classification and handwriting extraction
  // Using OpenRouter - models selected based on:
  // - Vision capability
  // - Medical domain performance
  // - Cost-effectiveness
  vlm: {
    model: process.env.VLM_MODEL || 'qwen/qwen-2-vl-72b-instruct',
    fallback: 'openai/gpt-4o',
    provider: 'openrouter'
  },

  // Text embeddings for semantic search
  // Using OpenAI's text-embedding-3-large (MTEB top performer)
  textEmbedding: {
    model: process.env.TEXT_EMBEDDING_MODEL || 'text-embedding-3-large',
    dimension: parseInt(process.env.TEXT_EMBEDDING_DIMENSION) || 1536,
    provider: process.env.TEXT_EMBEDDING_PROVIDER || 'openai'
  },

  // Vision embeddings for image search
  // Using OpenCLIP (available via HuggingFace)
  visionEmbedding: {
    model: 'openai/clip-vit-large-patch14',
    dimension: parseInt(process.env.VISION_EMBEDDING_DIMENSION) || 768,
    provider: 'huggingface'
  }
};

export default MODEL_CONFIG;
