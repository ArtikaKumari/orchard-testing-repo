/**
 * Available chat models for Sheldon mode
 */

export interface ChatModel {
  id: string
  name: string
  provider: string
  description?: string
}

export const CHAT_MODELS: ChatModel[] = [
  {
    id: 'claude-sonnet-4-5-20250929',
    name: 'Balanced',
    provider: 'Anthropic',
    description: 'Balanced quality and speed',
  },
  {
    id: 'claude-opus-4-6',
    name: 'Quality',
    provider: 'Anthropic',
    description: 'Highest quality',
  },
  {
    id: 'claude-haiku-4-5-20251001',
    name: 'Fast',
    provider: 'Anthropic',
    description: 'Fast and efficient',
  },
]

export const DEFAULT_MODEL = CHAT_MODELS[0].id
