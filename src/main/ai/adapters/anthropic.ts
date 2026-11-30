import { createAnthropic } from '@ai-sdk/anthropic'
import type { LanguageModel } from 'ai'
import { modelsURL } from '../url'
import { discoverOpenAIModels } from './discovery'
import type { DiscoveredModel, ProviderAdapter, ProviderConfig } from './types'

export const anthropicAdapter: ProviderAdapter = {
  id: 'anthropic',
  discoverModels(config: ProviderConfig): Promise<DiscoveredModel[]> {
    // Anthropic exposes /v1/models, but an older proxy may not; callers fall back to manual models.
    return discoverOpenAIModels(config, modelsURL(config.baseURL))
  },
  createModel(config: ProviderConfig, modelId: string): LanguageModel {
    const provider = createAnthropic({
      name: config.id,
      baseURL: config.baseURL,
      apiKey: config.apiKey ?? undefined
    })
    return provider.messages(modelId)
  }
}
