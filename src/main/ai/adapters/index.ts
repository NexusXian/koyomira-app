import { anthropicAdapter } from './anthropic'
import { openAICompatibleAdapter } from './openai-compatible'
import { openAIAdapter } from './openai'
import { ProviderManager } from './types'

export const providerManager = new ProviderManager()

providerManager.register(openAICompatibleAdapter)
providerManager.register(openAIAdapter)
providerManager.register(anthropicAdapter)
