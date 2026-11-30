import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import type { LanguageModel } from 'ai'
import { modelsURL } from '../url'
import { discoverOpenAIModels } from './discovery'
import type { DiscoveredModel, ProviderAdapter, ProviderConfig } from './types'

export const openAICompatibleAdapter: ProviderAdapter = {
  id: 'openai-compatible',
  discoverModels(config: ProviderConfig): Promise<DiscoveredModel[]> {
    return discoverOpenAIModels(config, modelsURL(config.baseURL))
  },
  createModel(config: ProviderConfig, modelId: string): LanguageModel {
    const provider = createOpenAICompatible<string, string, string, string>({
      name: config.id,
      baseURL: config.baseURL,
      apiKey: config.apiKey ?? undefined,
      includeUsage: true
    })
    return provider.chatModel(modelId)
  }
}
