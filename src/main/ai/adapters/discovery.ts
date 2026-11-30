import type { ModelCapabilities } from '../../../shared/ai'
import { AIServiceError, errorFromStatus, sanitizeDetail } from '../errors'
import type { DiscoveredModel, ProviderConfig } from './types'

const DISCOVERY_TIMEOUT_MS = 20_000

function authHeaders(config: ProviderConfig): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (config.protocol === 'anthropic') {
    headers['anthropic-version'] = '2023-06-01'
    if (config.apiKey) headers['x-api-key'] = config.apiKey
  } else if (config.apiKey) {
    headers.Authorization = `Bearer ${config.apiKey}`
  }
  return headers
}

async function fetchModels(config: ProviderConfig, url: string): Promise<unknown> {
  let response: Response
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: authHeaders(config),
      signal: AbortSignal.timeout(DISCOVERY_TIMEOUT_MS)
    })
  } catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new AIServiceError('CONNECTION_FAILED', 'The provider did not respond in time.', {
        retryable: true
      })
    }
    throw new AIServiceError(
      'CONNECTION_FAILED',
      'Could not reach the provider. Check the base URL and network connection.',
      { cause: error, retryable: true }
    )
  }
  const text = await response.text()
  if (!response.ok) {
    throw errorFromStatus(response.status, text, 'MODEL_DISCOVERY_FAILED')
  }
  try {
    return text ? JSON.parse(text) : null
  } catch {
    throw new AIServiceError('INVALID_RESPONSE', 'The provider returned a non-JSON model list.', {
      statusCode: response.status,
      detail: sanitizeDetail(text)
    })
  }
}

export function inferCapabilities(modelId: string): ModelCapabilities {
  const id = modelId.toLowerCase()
  return {
    streaming: true,
    reasoning: /(^|[-_/])(o[1-9](\b|-)|r1\b|reasoner|thinking|qwq)/.test(id),
    vision: /(vision|gpt-4o|gpt-4\.1|claude|gemini|pixtral|llava|omni|\bvl\b)/.test(id)
  }
}

export async function discoverOpenAIModels(
  config: ProviderConfig,
  url: string
): Promise<DiscoveredModel[]> {
  const data = await fetchModels(config, url)
  return parseModelList(data)
}

export function parseModelList(data: unknown): DiscoveredModel[] {
  const root = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : null
  const list = Array.isArray(data)
    ? data
    : root && Array.isArray(root.data)
      ? root.data
      : root && Array.isArray(root.models)
        ? root.models
        : root && Array.isArray(root.result)
          ? root.result
          : null
  if (!list) {
    throw new AIServiceError(
      'INVALID_RESPONSE',
      'The provider model list has an unexpected format.'
    )
  }

  const seen = new Set<string>()
  const models: DiscoveredModel[] = []
  for (const item of list) {
    const record =
      typeof item === 'object' && item !== null ? (item as Record<string, unknown>) : null
    const rawId =
      typeof item === 'string'
        ? item
        : typeof record?.id === 'string'
          ? record.id
          : typeof record?.model === 'string'
            ? record.model
            : typeof record?.name === 'string'
              ? record.name
              : ''
    const modelId = rawId.trim()
    if (!modelId || seen.has(modelId)) continue
    seen.add(modelId)
    const displayName =
      (typeof record?.display_name === 'string' && record.display_name.trim()) ||
      (typeof record?.name === 'string' && record.name.trim()) ||
      modelId
    models.push({
      modelId,
      displayName,
      capabilities: inferCapabilities(modelId)
    })
  }
  return models.sort((a, b) => a.modelId.localeCompare(b.modelId))
}
