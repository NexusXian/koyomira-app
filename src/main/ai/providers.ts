import { randomUUID } from 'crypto'
import type {
  AIConnectionResult,
  AIModel,
  AIModelDiscoveryResult,
  AIModelInput,
  AIModelPatch,
  AIProvider,
  AIProviderInput,
  AIProviderPatch,
  AIError,
  ModelCapabilities,
  ModelSource,
  ProviderProtocol
} from '../../shared/ai'
import { AI_FEATURE_KEYS, type AIFeatureConfig, type AIFeatureKey } from '../../shared/ai'
import { getDb } from '../db/client'
import { getSettings, updateSettings } from '../settings'
import { providerManager } from './adapters'
import type { DiscoveredModel, ProviderAdapter, ProviderConfig } from './adapters/types'
import { deleteCredential, getCredential, hasCredential, saveCredential } from './credentials'
import { AIServiceError, toAIError } from './errors'
import { normalizeBaseURL } from './url'

interface ProviderRow {
  id: string
  name: string
  protocol: ProviderProtocol
  base_url: string
  credential_id: string | null
  enabled: number
  last_error: string | null
  last_tested_at: number | null
  created_at: number
  updated_at: number
  version: number
}

interface ModelRow {
  id: string
  provider_id: string
  model_id: string
  display_name: string
  source: ModelSource
  capabilities: string | null
  enabled: number
  created_at: number
  updated_at: number
  version: number
}

interface FeatureRow {
  feature_key: AIFeatureKey
  provider_id: string | null
  model_id: string | null
  parameters: string | null
  enabled: number
  updated_at: number
}

function toProvider(row: ProviderRow): AIProvider {
  return {
    id: row.id,
    name: row.name,
    protocol: row.protocol,
    baseURL: row.base_url,
    enabled: row.enabled === 1,
    hasCredential: hasCredential(row.credential_id ?? row.id),
    lastError: row.last_error,
    lastTestedAt: row.last_tested_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version
  }
}

function parseCapabilities(value: string | null): ModelCapabilities {
  if (!value) return {}
  try {
    const parsed = JSON.parse(value) as unknown
    return typeof parsed === 'object' && parsed ? (parsed as ModelCapabilities) : {}
  } catch {
    return {}
  }
}

function toModel(row: ModelRow): AIModel {
  return {
    id: row.id,
    providerId: row.provider_id,
    modelId: row.model_id,
    name: row.display_name,
    source: row.source,
    capabilities: parseCapabilities(row.capabilities),
    enabled: row.enabled === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function providerRow(id: string): ProviderRow {
  const row = getDb().prepare('SELECT * FROM ai_providers WHERE id = ?').get(id) as
    ProviderRow | undefined
  if (!row) throw new AIServiceError('PROVIDER_NOT_FOUND', 'The AI provider was not found.')
  return row
}

function modelRow(id: string): ModelRow {
  const row = getDb().prepare('SELECT * FROM ai_models WHERE id = ?').get(id) as
    ModelRow | undefined
  if (!row) throw new AIServiceError('MODEL_NOT_FOUND', 'The AI model was not found.')
  return row
}

export function listProviders(): AIProvider[] {
  const rows = getDb()
    .prepare('SELECT * FROM ai_providers ORDER BY created_at, name COLLATE NOCASE')
    .all() as ProviderRow[]
  return rows.map(toProvider)
}

export function getProvider(id: string): AIProvider {
  return toProvider(providerRow(id))
}

/** Internal only: resolves the decrypted key for the main process. */
export function getProviderConfig(id: string): ProviderConfig {
  const row = providerRow(id)
  return {
    id: row.id,
    name: row.name,
    protocol: row.protocol,
    baseURL: row.base_url,
    apiKey: row.credential_id ? getCredential(row.credential_id) : null
  }
}

export function createProvider(input: AIProviderInput): AIProvider {
  const db = getDb()
  const id = randomUUID()
  const now = Date.now()
  const baseURL = normalizeBaseURL(input.baseURL, input.protocol)
  const apiKey = input.apiKey?.trim() ?? ''
  if (apiKey) saveCredential(id, apiKey)
  try {
    db.prepare(
      `INSERT INTO ai_providers (id, name, protocol, base_url, credential_id, enabled,
         created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      input.name,
      input.protocol,
      baseURL,
      apiKey ? id : null,
      input.enabled === false ? 0 : 1,
      now,
      now
    )
  } catch (error) {
    if (apiKey) {
      try {
        deleteCredential(id)
      } catch {
        // The row was not created, so an orphaned encrypted key is harmless.
      }
    }
    throw error
  }
  return getProvider(id)
}

export function updateProvider(id: string, patch: AIProviderPatch): AIProvider {
  const current = providerRow(id)
  const db = getDb()
  const now = Date.now()
  const name = patch.name ?? current.name
  const protocol = patch.protocol ?? current.protocol
  const baseURL = patch.baseURL ? normalizeBaseURL(patch.baseURL, protocol) : current.base_url
  const resetConnection =
    protocol !== current.protocol || baseURL !== current.base_url || patch.apiKey !== undefined

  let credentialId = current.credential_id
  if (patch.apiKey !== undefined) {
    const key = patch.apiKey?.trim() ?? ''
    if (key) {
      saveCredential(id, key)
      credentialId = id
    } else {
      deleteCredential(current.credential_id ?? id)
      credentialId = null
    }
  }

  db.prepare(
    `UPDATE ai_providers SET name = ?, protocol = ?, base_url = ?, credential_id = ?,
       enabled = ?, last_error = ?, last_tested_at = ?, updated_at = ?, version = version + 1
     WHERE id = ?`
  ).run(
    name,
    protocol,
    baseURL,
    credentialId,
    patch.enabled === undefined ? current.enabled : patch.enabled ? 1 : 0,
    resetConnection ? null : current.last_error,
    resetConnection ? null : current.last_tested_at,
    now,
    id
  )
  return getProvider(id)
}

export function setProviderEnabled(id: string, enabled: boolean): AIProvider {
  return updateProvider(id, { enabled })
}

/** Used by the credentials API; the provider row only keeps a reference. */
export function setProviderCredential(id: string, apiKey: string | null): AIProvider {
  providerRow(id)
  const key = apiKey?.trim() ?? ''
  if (key) saveCredential(id, key)
  else deleteCredential(id)
  getDb()
    .prepare(
      `UPDATE ai_providers SET credential_id = ?, last_error = NULL, last_tested_at = NULL,
         updated_at = ?, version = version + 1
       WHERE id = ?`
    )
    .run(key ? id : null, Date.now(), id)
  return getProvider(id)
}

export function removeProvider(id: string): void {
  const current = providerRow(id)
  deleteCredential(current.credential_id ?? id)
  const db = getDb()
  db.prepare(
    `UPDATE ai_feature_configs SET provider_id = NULL, model_id = NULL, updated_at = ?,
       version = version + 1
     WHERE provider_id = ?`
  ).run(Date.now(), id)
  db.prepare('DELETE FROM ai_providers WHERE id = ?').run(id)
  const ai = getSettings().ai
  if (ai.defaultProviderId === id) {
    updateSettings({ ai: { ...ai, defaultProviderId: null, defaultModelId: null } })
  }
}

function markTested(id: string, error?: AIError): void {
  getDb()
    .prepare(
      `UPDATE ai_providers SET last_error = ?, last_tested_at = ?, updated_at = ?,
         version = version + 1
       WHERE id = ?`
    )
    .run(error ? error.message.slice(0, 500) : null, Date.now(), Date.now(), id)
}

function adapterFor(protocol: ProviderProtocol): ProviderAdapter {
  const adapter = providerManager.get(protocol)
  if (!adapter) {
    throw new AIServiceError(
      'UNSUPPORTED_PROTOCOL',
      'This provider protocol is not supported by an installed adapter.'
    )
  }
  return adapter
}

export async function testProvider(id: string): Promise<AIConnectionResult> {
  const started = Date.now()
  try {
    const config = getProviderConfig(id)
    const adapter = adapterFor(config.protocol)
    const models = await adapter.discoverModels(config)
    markTested(id)
    return {
      ok: true,
      latencyMs: Date.now() - started,
      modelCount: models.length,
      modelsSupported: true
    }
  } catch (error) {
    if (error instanceof AIServiceError && (error.statusCode === 404 || error.statusCode === 405)) {
      markTested(id)
      return {
        ok: true,
        latencyMs: Date.now() - started,
        modelCount: 0,
        modelsSupported: false,
        message: 'Connected, but this provider does not expose a model list. Add models manually.'
      }
    }
    const aiError = toAIError(error, 'CONNECTION_FAILED')
    markTested(id, aiError)
    return { ok: false, error: aiError }
  }
}

export async function discoverProviderModels(id: string): Promise<AIModelDiscoveryResult> {
  try {
    const config = getProviderConfig(id)
    const adapter = adapterFor(config.protocol)
    const discovered = await adapter.discoverModels(config)
    const counts = persistDiscoveredModels(id, discovered)
    markTested(id)
    return {
      ok: true,
      models: listModels(id),
      ...counts
    }
  } catch (error) {
    const aiError = toAIError(error, 'MODEL_DISCOVERY_FAILED')
    markTested(id, aiError)
    return { ok: false, error: aiError }
  }
}

function persistDiscoveredModels(
  providerId: string,
  discovered: DiscoveredModel[]
): { added: number; updated: number; disabled: number } {
  const db = getDb()
  const now = Date.now()
  const existing = db
    .prepare('SELECT * FROM ai_models WHERE provider_id = ?')
    .all(providerId) as ModelRow[]
  const byModelId = new Map(existing.map((row) => [row.model_id, row]))
  const seen = new Set<string>()
  let added = 0
  let updated = 0
  let disabled = 0

  db.transaction(() => {
    for (const item of discovered) {
      seen.add(item.modelId)
      const current = byModelId.get(item.modelId)
      if (current) {
        if (current.source === 'remote') {
          db.prepare(
            `UPDATE ai_models SET display_name = ?, capabilities = ?, updated_at = ?,
               version = version + 1
             WHERE id = ?`
          ).run(item.displayName, JSON.stringify(item.capabilities), now, current.id)
          updated++
        }
        continue
      }
      db.prepare(
        `INSERT INTO ai_models (id, provider_id, model_id, display_name, source, capabilities,
           enabled, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'remote', ?, 1, ?, ?)`
      ).run(
        randomUUID(),
        providerId,
        item.modelId,
        item.displayName,
        JSON.stringify(item.capabilities),
        now,
        now
      )
      added++
    }
    for (const current of existing) {
      if (current.source !== 'remote' || seen.has(current.model_id) || current.enabled === 0) {
        continue
      }
      db.prepare(
        'UPDATE ai_models SET enabled = 0, updated_at = ?, version = version + 1 WHERE id = ?'
      ).run(now, current.id)
      disabled++
    }
  })()
  return { added, updated, disabled }
}

export function listModels(providerId?: string): AIModel[] {
  const db = getDb()
  const rows = providerId
    ? (db
        .prepare(
          `SELECT * FROM ai_models WHERE provider_id = ?
           ORDER BY enabled DESC, display_name COLLATE NOCASE`
        )
        .all(providerId) as ModelRow[])
    : (db
        .prepare(
          `SELECT * FROM ai_models
           ORDER BY provider_id, enabled DESC, display_name COLLATE NOCASE`
        )
        .all() as ModelRow[])
  return rows.map(toModel)
}

export function addModel(providerId: string, input: AIModelInput): AIModel {
  providerRow(providerId)
  const db = getDb()
  const now = Date.now()
  const modelId = input.modelId.trim()
  const existing = db
    .prepare('SELECT * FROM ai_models WHERE provider_id = ? AND model_id = ?')
    .get(providerId, modelId) as ModelRow | undefined
  if (existing) {
    db.prepare(
      `UPDATE ai_models SET display_name = ?, enabled = 1, updated_at = ?,
         version = version + 1
       WHERE id = ?`
    ).run(input.name?.trim() || existing.display_name, now, existing.id)
    return toModel(modelRow(existing.id))
  }
  const id = randomUUID()
  db.prepare(
    `INSERT INTO ai_models (id, provider_id, model_id, display_name, source, capabilities,
       enabled, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'manual', ?, ?, ?, ?)`
  ).run(
    id,
    providerId,
    modelId,
    input.name?.trim() || modelId,
    JSON.stringify(input.capabilities ?? { streaming: true }),
    input.enabled === false ? 0 : 1,
    now,
    now
  )
  return toModel(modelRow(id))
}

export function updateModel(id: string, patch: AIModelPatch): AIModel {
  const current = modelRow(id)
  getDb()
    .prepare(
      `UPDATE ai_models SET display_name = ?, capabilities = ?, enabled = ?, updated_at = ?,
         version = version + 1
       WHERE id = ?`
    )
    .run(
      patch.name?.trim() || current.display_name,
      patch.capabilities === undefined ? current.capabilities : JSON.stringify(patch.capabilities),
      patch.enabled === undefined ? current.enabled : patch.enabled ? 1 : 0,
      Date.now(),
      id
    )
  return toModel(modelRow(id))
}

export function removeModel(id: string): void {
  const current = modelRow(id)
  getDb().prepare('DELETE FROM ai_models WHERE id = ?').run(id)
  const ai = getSettings().ai
  if (ai.defaultModelId === current.model_id && ai.defaultProviderId === current.provider_id) {
    updateSettings({ ai: { ...ai, defaultModelId: null } })
  }
}

export function findModel(providerId: string, modelId: string): AIModel | null {
  const row = getDb()
    .prepare('SELECT * FROM ai_models WHERE provider_id = ? AND model_id = ?')
    .get(providerId, modelId) as ModelRow | undefined
  return row ? toModel(row) : null
}

export function resolveModel(providerId: string, modelId: string): AIModel {
  const model = findModel(providerId, modelId)
  if (!model || !model.enabled) {
    throw new AIServiceError('MODEL_NOT_FOUND', 'The selected AI model is not available.')
  }
  return model
}

/* Feature routing */

function toFeature(row: FeatureRow): AIFeatureConfig {
  let parameters: Record<string, unknown> = {}
  try {
    const parsed = row.parameters ? (JSON.parse(row.parameters) as unknown) : null
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      parameters = parsed as Record<string, unknown>
    }
  } catch {
    parameters = {}
  }
  return {
    featureKey: row.feature_key,
    providerId: row.provider_id,
    modelId: row.provider_id ? row.model_id : null,
    parameters,
    enabled: row.enabled === 1,
    updatedAt: row.updated_at
  }
}

export function listFeatureConfigs(): AIFeatureConfig[] {
  const rows = getDb()
    .prepare('SELECT * FROM ai_feature_configs ORDER BY feature_key')
    .all() as FeatureRow[]
  const byKey = new Map(rows.map((row) => [row.feature_key, toFeature(row)]))
  return AI_FEATURE_KEYS.map(
    (key) =>
      byKey.get(key) ?? {
        featureKey: key,
        providerId: null,
        modelId: null,
        parameters: {},
        enabled: true,
        updatedAt: 0
      }
  )
}

export function getFeatureConfig(feature: AIFeatureKey): AIFeatureConfig | null {
  const row = getDb()
    .prepare('SELECT * FROM ai_feature_configs WHERE feature_key = ?')
    .get(feature) as FeatureRow | undefined
  return row ? toFeature(row) : null
}

export function setFeatureConfig(
  feature: AIFeatureKey,
  providerId: string | null,
  modelId: string | null,
  parameters: Record<string, unknown> = {}
): AIFeatureConfig {
  const db = getDb()
  const now = Date.now()
  const id = randomUUID()
  db.prepare(
    `INSERT INTO ai_feature_configs (id, feature_key, provider_id, model_id, parameters, enabled,
       created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?)
     ON CONFLICT(feature_key) DO UPDATE SET
       provider_id = excluded.provider_id,
       model_id = excluded.model_id,
       parameters = excluded.parameters,
       updated_at = excluded.updated_at,
       version = version + 1`
  ).run(id, feature, providerId, modelId, JSON.stringify(parameters), now, now)
  const config = getFeatureConfig(feature)
  if (!config) throw new Error('Feature config was not saved')
  return config
}

export function removeFeatureConfig(feature: AIFeatureKey): void {
  getDb().prepare('DELETE FROM ai_feature_configs WHERE feature_key = ?').run(feature)
}
