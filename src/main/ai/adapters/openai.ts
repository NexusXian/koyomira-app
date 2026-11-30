import { createOpenAI } from '@ai-sdk/openai'
import type { LanguageModel } from 'ai'
import { modelsURL } from '../url'
import { discoverOpenAIModels } from './discovery'
import type { DiscoveredModel, ProviderAdapter, ProviderConfig } from './types'

export const openAIAdapter: ProviderAdapter = {
  id: 'openai',
  discoverModels(config: ProviderConfig): Promise<DiscoveredModel[]> {
    return discoverOpenAIModels(config, modelsURL(config.baseURL))
  },
  createModel(config: ProviderConfig, modelId: string): LanguageModel {
    const provider = createOpenAI({
      name: config.id,
      baseURL: config.baseURL,
      apiKey: config.apiKey ?? undefined
    })
    return provider.chat(modelId)
  }
}
