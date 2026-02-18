// config/chronology-models.js
// Available models for chronology generation via OpenRouter

export const CHRONOLOGY_MODELS = [
  {
    id: 'x-ai/grok-4-fast',
    name: 'Grok-4 Fast',
    provider: 'xAI',
    contextWindow: 200000,
    speed: 'fast',
    cost: 'medium',
    description: 'Latency-optimised Grok 4 variant tuned for rapid timelines'
  },
  {
    id: 'openai/gpt-5-nano',
    name: 'GPT-5 Nano',
    provider: 'OpenAI',
    contextWindow: 200000,
    speed: 'very-fast',
    cost: 'low',
    description: 'Lightweight GPT-5 release aimed at high-volume summarisation'
  },
  {
    id: 'openai/gpt-5-mini',
    name: 'GPT-5 Mini',
    provider: 'OpenAI',
    contextWindow: 200000,
    speed: 'fast',
    cost: 'low',
    description: 'Balanced GPT-5 model for structured outputs and citations'
  },
  {
    id: 'qwen/qwen3-vl-235b-a22b-thinking',
    name: 'Qwen3 VL 235B (Thinking)',
    provider: 'Qwen',
    contextWindow: 128000,
    speed: 'slow',
    cost: 'high',
    description: 'Large multimodal Qwen3 model that emits deliberate traces'
  }
];

export function getModelById(modelId) {
  return CHRONOLOGY_MODELS.find(m => m.id === modelId);
}

export function getDefaultModel() {
  return CHRONOLOGY_MODELS[0];
}

export default {
  CHRONOLOGY_MODELS,
  getModelById,
  getDefaultModel
};
