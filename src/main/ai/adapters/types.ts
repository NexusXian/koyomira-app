import type { LanguageModel } from 'ai'
import type { ModelCapabilities, ProviderProtocol } from '../../../shared/ai'

export interface ProviderConfig {
  id: string
  name: string
  protocol: ProviderProtocol
  baseURL: string
  /** Resolved in the main process only. */
  apiKey: string | null
}

export interface DiscoveredModel {
  modelId: string
  displayName: string
  capabilities: ModelCapabilities
}

/** One adapter per protocol; adding a provider protocol must not touch AI Service. */
export interface ProviderAdapter {
  id: ProviderProtocol
  discoverModels(config: ProviderConfig): Promise<DiscoveredModel[]>
  createModel(config: ProviderConfig, modelId: string): LanguageModel
}

export class ProviderManager {
  private adapters = new Map<string, ProviderAdapter>()

  register(adapter: ProviderAdapter): void {
    this.adapters.set(adapter.id, adapter)
  }

  get(protocol: string): ProviderAdapter | undefined {
    return this.adapters.get(protocol)
  }
}
