import { useEffect, useMemo, useState } from 'react'
import {
  Bot,
  Check,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Server,
  Trash2,
  Wifi,
  X
} from 'lucide-react'
import type {
  AIConnectionResult,
  AIFeatureConfig,
  AIFeatureKey,
  AIModel,
  AIProvider,
  AIReasoningEffort,
  ProviderProtocol
} from '../../../shared/ai'
import {
  AI_FEATURE_KEYS,
  AI_LIMITS,
  AI_REASONING_EFFORTS,
  PROVIDER_PROTOCOLS
} from '../../../shared/ai'
import type { MessageKey } from '../../../shared/messages'
import { useSettings, useT } from '../stores/settings'
import { NumberField } from './NumberField'

const FEATURE_LABEL: Record<AIFeatureKey, MessageKey> = {
  chat: 'ai.settings.feature.chat',
  polish: 'ai.settings.feature.polish',
  continue: 'ai.settings.feature.continue',
  'character-analysis': 'ai.settings.feature.character',
  roleplay: 'ai.settings.feature.roleplay',
  'plot-analysis': 'ai.settings.feature.plot',
  'chapter-summary': 'ai.settings.feature.summary'
}

type TestState = AIConnectionResult | 'testing'

interface ProviderDraft {
  id: string | null
  name: string
  protocol: ProviderProtocol
  baseURL: string
  apiKey: string
  enabled: boolean
  clearKey: boolean
}

function newDraft(): ProviderDraft {
  return {
    id: null,
    name: '',
    protocol: 'openai-compatible',
    baseURL: '',
    apiKey: '',
    enabled: true,
    clearKey: false
  }
}

function messageOf(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error)
  return raw.replace(/^Error invoking remote method '[^']+':\s*(?:AIServiceError|Error):\s*/, '')
}

export function AISettings(): React.JSX.Element {
  const t = useT()
  const settings = useSettings((s) => s.settings)
  const updateSettings = useSettings((s) => s.update)
  const [providers, setProviders] = useState<AIProvider[]>([])
  const [models, setModels] = useState<AIModel[]>([])
  const [features, setFeatures] = useState<AIFeatureConfig[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [draft, setDraft] = useState<ProviderDraft | null>(null)
  const [selectedProvider, setSelectedProvider] = useState('')
  const [modelId, setModelId] = useState('')
  const [modelName, setModelName] = useState('')
  const [tests, setTests] = useState<Record<string, TestState>>({})
  const [busy, setBusy] = useState<string | null>(null)

  const ai = settings.ai
  const selected = providers.find((provider) => provider.id === selectedProvider) ?? null
  const providerModels = useMemo(
    () => models.filter((model) => model.providerId === selectedProvider),
    [models, selectedProvider]
  )

  const reload = async (): Promise<void> => {
    const [nextProviders, nextModels, nextFeatures] = await Promise.all([
      window.api.ai.providers.list(),
      window.api.ai.models.list(),
      window.api.ai.features.list()
    ])
    setProviders(nextProviders)
    setModels(nextModels)
    setFeatures(nextFeatures)
    setSelectedProvider((current) =>
      current && nextProviders.some((provider) => provider.id === current)
        ? current
        : (nextProviders[0]?.id ?? '')
    )
  }

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        await reload()
      } catch (err) {
        if (alive) setError(t('ai.settings.error', { message: messageOf(err) }))
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
    // The AI settings subtree loads once when the settings page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const setAI = (patch: Partial<typeof ai>): void => {
    void updateSettings({ ai: { ...ai, ...patch } })
  }

  const enabledModels = (providerId: string): AIModel[] =>
    models.filter((model) => model.providerId === providerId && model.enabled)

  const setDefaultProvider = (providerId: string): void => {
    if (!providerId) {
      setAI({ defaultProviderId: null, defaultModelId: null })
      return
    }
    const model = enabledModels(providerId)[0]
    setAI({ defaultProviderId: providerId, defaultModelId: model?.modelId ?? null })
  }

  const startAdd = (): void => {
    setDraft(newDraft())
    setError(null)
    setNotice(null)
  }

  const startEdit = (provider: AIProvider): void => {
    setDraft({
      id: provider.id,
      name: provider.name,
      protocol: provider.protocol,
      baseURL: provider.baseURL,
      apiKey: '',
      enabled: provider.enabled,
      clearKey: false
    })
  }

  const saveProvider = async (): Promise<void> => {
    if (!draft) return
    setBusy('provider-save')
    setError(null)
    try {
      const patch = {
        name: draft.name.trim(),
        protocol: draft.protocol,
        baseURL: draft.baseURL.trim(),
        enabled: draft.enabled,
        ...(draft.clearKey
          ? { apiKey: null }
          : draft.apiKey.trim()
            ? { apiKey: draft.apiKey.trim() }
            : {})
      }
      if (draft.id) await window.api.ai.providers.update(draft.id, patch)
      else await window.api.ai.providers.create(patch)
      setDraft(null)
      setNotice(t('ai.settings.providerSaved'))
      await reload()
    } catch (err) {
      setError(t('ai.settings.error', { message: messageOf(err) }))
    } finally {
      setBusy(null)
    }
  }

  const removeProvider = async (provider: AIProvider): Promise<void> => {
    if (!window.confirm(t('ai.settings.providerDeleteConfirm', { name: provider.name }))) return
    setError(null)
    try {
      await window.api.ai.providers.remove(provider.id)
      if (selectedProvider === provider.id) setSelectedProvider('')
      await reload()
    } catch (err) {
      setError(t('ai.settings.error', { message: messageOf(err) }))
    }
  }

  const testProvider = async (provider: AIProvider): Promise<void> => {
    setTests((current) => ({ ...current, [provider.id]: 'testing' }))
    setError(null)
    try {
      const result = await window.api.ai.providers.test(provider.id)
      setTests((current) => ({ ...current, [provider.id]: result }))
      await reload()
    } catch (err) {
      setTests((current) => {
        const next = { ...current }
        delete next[provider.id]
        return next
      })
      setError(t('ai.settings.error', { message: messageOf(err) }))
    }
  }

  const discover = async (provider: AIProvider): Promise<void> => {
    setBusy(`discover:${provider.id}`)
    setError(null)
    try {
      const result = await window.api.ai.providers.discoverModels(provider.id)
      if (!result.ok) {
        setError(t('ai.settings.error', { message: result.error.message }))
      } else {
        setNotice(t('ai.settings.modelsRefreshed'))
      }
      await reload()
    } catch (err) {
      setError(t('ai.settings.error', { message: messageOf(err) }))
    } finally {
      setBusy(null)
    }
  }

  const clearCredential = async (provider: AIProvider): Promise<void> => {
    setError(null)
    try {
      await window.api.ai.credentials.clear(provider.id)
      setNotice(t('ai.settings.providerSaved'))
      await reload()
    } catch (err) {
      setError(t('ai.settings.error', { message: messageOf(err) }))
    }
  }

  const addModel = async (): Promise<void> => {
    if (!selectedProvider || !modelId.trim()) return
    setError(null)
    try {
      await window.api.ai.models.add(selectedProvider, {
        modelId: modelId.trim(),
        name: modelName.trim() || undefined
      })
      setModelId('')
      setModelName('')
      setNotice(t('ai.settings.modelAdded'))
      await reload()
    } catch (err) {
      setError(t('ai.settings.error', { message: messageOf(err) }))
    }
  }

  const toggleModel = async (model: AIModel): Promise<void> => {
    setError(null)
    try {
      await window.api.ai.models.update(model.id, { enabled: !model.enabled })
      await reload()
    } catch (err) {
      setError(t('ai.settings.error', { message: messageOf(err) }))
    }
  }

  const removeModel = async (model: AIModel): Promise<void> => {
    if (!window.confirm(t('ai.settings.modelDeleteConfirm', { name: model.name }))) return
    setError(null)
    try {
      await window.api.ai.models.remove(model.id)
      await reload()
    } catch (err) {
      setError(t('ai.settings.error', { message: messageOf(err) }))
    }
  }

  const saveFeature = async (
    feature: AIFeatureKey,
    providerId: string | null,
    modelId: string | null,
    parameters: Record<string, unknown>
  ): Promise<void> => {
    if (!providerId && !modelId && Object.keys(parameters).length === 0) {
      await window.api.ai.features.clear(feature)
    } else {
      await window.api.ai.features.set(feature, { providerId, modelId, parameters })
    }
  }

  const setFeatureProvider = async (feature: AIFeatureKey, providerId: string): Promise<void> => {
    const parameters = features.find((item) => item.featureKey === feature)?.parameters ?? {}
    setError(null)
    try {
      if (!providerId) {
        await saveFeature(feature, null, null, parameters)
      } else {
        const model = enabledModels(providerId)[0]
        if (!model) {
          setError(t('ai.settings.error', { message: t('ai.settings.modelEmpty') }))
          return
        }
        await saveFeature(feature, providerId, model.modelId, parameters)
      }
      const next = await window.api.ai.features.list()
      setFeatures(next)
    } catch (err) {
      setError(t('ai.settings.error', { message: messageOf(err) }))
    }
  }

  const setFeatureModel = async (feature: AIFeatureKey, value: string): Promise<void> => {
    const config = features.find((item) => item.featureKey === feature)
    if (!config?.providerId) return
    setError(null)
    try {
      await saveFeature(
        feature,
        value ? config.providerId : null,
        value || null,
        config.parameters ?? {}
      )
      const next = await window.api.ai.features.list()
      setFeatures(next)
    } catch (err) {
      setError(t('ai.settings.error', { message: messageOf(err) }))
    }
  }

  const setFeatureReasoning = async (feature: AIFeatureKey, value: string): Promise<void> => {
    const config = features.find((item) => item.featureKey === feature)
    const parameters = { ...(config?.parameters ?? {}) }
    if (value) parameters.reasoningEffort = value
    else delete parameters.reasoningEffort
    setError(null)
    try {
      await saveFeature(
        feature,
        config?.providerId && config.modelId ? config.providerId : null,
        config?.providerId && config.modelId ? config.modelId : null,
        parameters
      )
      const next = await window.api.ai.features.list()
      setFeatures(next)
    } catch (err) {
      setError(t('ai.settings.error', { message: messageOf(err) }))
    }
  }

  const testLabel = (provider: AIProvider): string | null => {
    const state = tests[provider.id]
    if (!state) {
      if (provider.lastError) return t('ai.settings.lastError', { message: provider.lastError })
      if (provider.lastTestedAt) return t('ai.settings.connected')
      return t('ai.settings.neverTested')
    }
    if (state === 'testing') return t('ai.settings.testing')
    if (state.ok) {
      return state.modelsSupported
        ? t('ai.settings.providerTestOk', { ms: state.latencyMs, n: state.modelCount })
        : t('ai.settings.providerTestUnsupported')
    }
    return t('ai.settings.error', { message: state.error.message })
  }

  if (loading) {
    return (
      <section className="settings-group" data-tour="settings-ai">
        <h3>{t('ai.settings.title')}</h3>
        <div className="settings-row">
          <span className="muted">{t('ai.settings.loading')}</span>
        </div>
      </section>
    )
  }

  return (
    <>
      <section className="settings-group" data-tour="settings-ai">
        <h3>{t('ai.settings.title')}</h3>
        <div className="settings-row">
          <span className="settings-text">
            <span className="settings-label">
              <Bot />
              {t('ai.settings.enable')}
            </span>
            <span className="settings-hint">{t('ai.settings.enableHint')}</span>
          </span>
          <label className="switch">
            <input
              type="checkbox"
              checked={ai.enabled}
              aria-label={t('ai.settings.enable')}
              onChange={(event) => setAI({ enabled: event.target.checked })}
            />
            <span className="switch-track" aria-hidden="true" />
          </label>
        </div>

        <div className="settings-row">
          <label className="settings-label" htmlFor="ai-default-provider">
            <Server />
            {t('ai.settings.defaultProvider')}
          </label>
          <select
            id="ai-default-provider"
            value={ai.defaultProviderId ?? ''}
            onChange={(event) => setDefaultProvider(event.target.value)}
          >
            <option value="">{t('ai.settings.useDefault')}</option>
            {providers.map((provider) => (
              <option key={provider.id} value={provider.id}>
                {provider.name}
              </option>
            ))}
          </select>
        </div>

        <div className="settings-row">
          <label className="settings-label" htmlFor="ai-default-model">
            <KeyRound />
            {t('ai.settings.defaultModel')}
          </label>
          <select
            id="ai-default-model"
            value={ai.defaultModelId ?? ''}
            disabled={!ai.defaultProviderId}
            onChange={(event) => setAI({ defaultModelId: event.target.value || null })}
          >
            <option value="">{t('ai.settings.useDefault')}</option>
            {ai.defaultProviderId
              ? enabledModels(ai.defaultProviderId).map((model) => (
                  <option key={model.id} value={model.modelId}>
                    {model.name}
                  </option>
                ))
              : null}
          </select>
        </div>

        <div className="settings-row">
          <span className="settings-text">
            <label className="settings-label" htmlFor="ai-reasoning">
              {t('ai.settings.reasoning')}
            </label>
            <span className="settings-hint">{t('ai.settings.reasoningHint')}</span>
          </span>
          <select
            id="ai-reasoning"
            value={ai.reasoningEffort}
            onChange={(event) =>
              setAI({ reasoningEffort: event.target.value as AIReasoningEffort })
            }
          >
            {AI_REASONING_EFFORTS.map((effort) => (
              <option key={effort} value={effort}>
                {t(`ai.settings.reasoning.${effort}`)}
              </option>
            ))}
          </select>
        </div>

        <div className="settings-row">
          <span className="settings-text">
            <label className="settings-label" htmlFor="ai-temperature">
              {t('ai.settings.temperature')}
            </label>
            <span className="settings-hint">{t('ai.settings.temperatureHint')}</span>
          </span>
          <NumberField
            id="ai-temperature"
            className="ai-number-input"
            value={ai.temperature}
            min={AI_LIMITS.temperature.min}
            max={AI_LIMITS.temperature.max}
            step={0.1}
            onChange={(value) =>
              setAI({
                temperature: Math.min(
                  AI_LIMITS.temperature.max,
                  Math.max(AI_LIMITS.temperature.min, value)
                )
              })
            }
          />
        </div>

        <div className="settings-row">
          <span className="settings-text">
            <label className="settings-label" htmlFor="ai-max-tokens">
              {t('ai.settings.maxOutputTokens')}
            </label>
            <span className="settings-hint">{t('ai.settings.maxOutputTokensHint')}</span>
          </span>
          <NumberField
            id="ai-max-tokens"
            className="ai-number-input"
            value={ai.maxOutputTokens}
            min={AI_LIMITS.maxOutputTokens.min}
            max={AI_LIMITS.maxOutputTokens.max}
            step={64}
            onChange={(value) =>
              setAI({
                maxOutputTokens: Math.min(
                  AI_LIMITS.maxOutputTokens.max,
                  Math.max(AI_LIMITS.maxOutputTokens.min, Math.round(value))
                )
              })
            }
          />
        </div>

        <div className="settings-row">
          <span className="settings-text">
            <label className="settings-label" htmlFor="ai-timeout">
              {t('ai.settings.timeout')}
            </label>
            <span className="settings-hint">{t('ai.settings.timeoutHint')}</span>
          </span>
          <span className="ai-timeout">
            <NumberField
              id="ai-timeout"
              className="ai-number-input"
              value={Math.round(ai.timeoutMs / 1000)}
              min={AI_LIMITS.timeoutMs.min / 1000}
              max={AI_LIMITS.timeoutMs.max / 1000}
              step={5}
              onChange={(value) =>
                setAI({
                  timeoutMs: Math.min(
                    AI_LIMITS.timeoutMs.max,
                    Math.max(AI_LIMITS.timeoutMs.min, Math.round(value * 1000))
                  )
                })
              }
            />
            <span className="muted">{t('ai.settings.seconds')}</span>
          </span>
        </div>
      </section>

      {(error || notice) && (
        <section className="settings-group">
          <div className={`ai-settings-message ${error ? 'error' : ''}`} role="status">
            <span>{error ?? notice}</span>
            <button
              type="button"
              className="icon-btn"
              aria-label={t('common.close')}
              title={t('common.close')}
              onClick={() => {
                setError(null)
                setNotice(null)
              }}
            >
              <X />
            </button>
          </div>
        </section>
      )}

      <section className="settings-group">
        <h3>{t('ai.settings.providers')}</h3>
        <p className="settings-hint ai-settings-hint">{t('ai.settings.providersHint')}</p>
        {providers.length === 0 ? (
          <div className="settings-row">
            <span className="muted">{t('ai.settings.providerEmpty')}</span>
          </div>
        ) : (
          <div className="ai-provider-list">
            {providers.map((provider) => {
              const state = tests[provider.id]
              const testText = testLabel(provider)
              return (
                <article className="ai-provider-card" key={provider.id}>
                  <header>
                    <div>
                      <strong>{provider.name}</strong>
                      <span className={`ai-badge ${provider.enabled ? 'ok' : ''}`}>
                        {provider.enabled ? t('ai.settings.providerEnabled') : null}
                      </span>
                    </div>
                    <div className="ai-provider-actions">
                      <button
                        type="button"
                        className="ghost"
                        disabled={state === 'testing'}
                        onClick={() => void testProvider(provider)}
                      >
                        {state === 'testing' ? <Loader2 className="spin" /> : <Wifi />}
                        {t('ai.settings.providerTest')}
                      </button>
                      <button
                        type="button"
                        className="ghost"
                        disabled={busy === `discover:${provider.id}`}
                        onClick={() => void discover(provider)}
                      >
                        {busy === `discover:${provider.id}` ? (
                          <Loader2 className="spin" />
                        ) : (
                          <RefreshCw />
                        )}
                        {t('ai.settings.providerDiscover')}
                      </button>
                      <button type="button" className="ghost" onClick={() => startEdit(provider)}>
                        {t('common.edit')}
                      </button>
                      <button
                        type="button"
                        className="ghost danger"
                        onClick={() => void removeProvider(provider)}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  </header>
                  <div className="ai-provider-meta">
                    <span>{t(`ai.protocol.${provider.protocol}` as MessageKey)}</span>
                    <span className="ai-provider-url">{provider.baseURL}</span>
                  </div>
                  <div className="ai-provider-status">
                    <span>{testText}</span>
                    <span className={`ai-badge ${provider.hasCredential ? 'ok' : ''}`}>
                      {provider.hasCredential
                        ? t('ai.settings.providerCredential')
                        : t('ai.settings.providerNoCredential')}
                    </span>
                    {provider.hasCredential && (
                      <button
                        type="button"
                        className="ghost"
                        onClick={() => void clearCredential(provider)}
                      >
                        {t('ai.settings.providerApiKeyClear')}
                      </button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}

        {draft ? (
          <form
            className="ai-provider-form"
            onSubmit={(event) => {
              event.preventDefault()
              void saveProvider()
            }}
          >
            <h4>{draft.id ? t('ai.settings.providerEdit') : t('ai.settings.providerAdd')}</h4>
            <label>
              {t('ai.settings.providerName')}
              <input
                value={draft.name}
                required
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              />
            </label>
            <label>
              {t('ai.settings.providerProtocol')}
              <select
                value={draft.protocol}
                onChange={(event) =>
                  setDraft({ ...draft, protocol: event.target.value as ProviderProtocol })
                }
              >
                {PROVIDER_PROTOCOLS.map((protocol) => (
                  <option key={protocol} value={protocol}>
                    {t(`ai.protocol.${protocol}` as MessageKey)}
                  </option>
                ))}
              </select>
            </label>
            <label className="full">
              {t('ai.settings.providerBaseURL')}
              <input
                value={draft.baseURL}
                required
                placeholder="https://api.example.com/v1"
                onChange={(event) => setDraft({ ...draft, baseURL: event.target.value })}
              />
              <span className="settings-hint">{t('ai.settings.providerBaseURLHint')}</span>
            </label>
            <label className="full">
              {t('ai.settings.providerApiKey')}
              <input
                type="password"
                value={draft.apiKey}
                autoComplete="off"
                placeholder={
                  draft.id ? t('ai.settings.providerApiKeyKeep') : t('ai.settings.providerApiKey')
                }
                disabled={draft.clearKey}
                onChange={(event) => setDraft({ ...draft, apiKey: event.target.value })}
              />
            </label>
            {draft.id && (
              <label className="ai-check full">
                <input
                  type="checkbox"
                  checked={draft.clearKey}
                  onChange={(event) => setDraft({ ...draft, clearKey: event.target.checked })}
                />
                {t('ai.settings.providerApiKeyClear')}
              </label>
            )}
            <label className="ai-check">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })}
              />
              {t('ai.settings.providerEnabled')}
            </label>
            <div className="ai-form-actions full">
              <button type="button" className="ghost" onClick={() => setDraft(null)}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="primary" disabled={busy === 'provider-save'}>
                {busy === 'provider-save' ? <Loader2 className="spin" /> : <Check />}
                {t('common.save')}
              </button>
            </div>
          </form>
        ) : (
          <div className="ai-settings-actions">
            <button type="button" className="primary" onClick={startAdd}>
              <Plus />
              {t('ai.settings.providerAdd')}
            </button>
          </div>
        )}
      </section>

      <section className="settings-group">
        <h3>{t('ai.settings.models')}</h3>
        <p className="settings-hint ai-settings-hint">{t('ai.settings.modelsHint')}</p>
        <div className="settings-row">
          <label className="settings-label" htmlFor="ai-model-provider">
            {t('ai.settings.providers')}
          </label>
          <select
            id="ai-model-provider"
            value={selectedProvider}
            onChange={(event) => setSelectedProvider(event.target.value)}
          >
            {providers.map((provider) => (
              <option key={provider.id} value={provider.id}>
                {provider.name}
              </option>
            ))}
          </select>
        </div>

        {selected ? (
          <>
            <div className="ai-model-list">
              {providerModels.length === 0 ? (
                <div className="settings-row">
                  <span className="muted">{t('ai.settings.modelEmpty')}</span>
                </div>
              ) : (
                providerModels.map((model) => (
                  <div className="ai-model-row" key={model.id}>
                    <label className="ai-check">
                      <input
                        type="checkbox"
                        checked={model.enabled}
                        aria-label={t('ai.settings.modelEnabled')}
                        onChange={() => void toggleModel(model)}
                      />
                    </label>
                    <div className="ai-model-main">
                      <strong>{model.name}</strong>
                      <span className="muted">{model.modelId}</span>
                    </div>
                    <span className="ai-badge">
                      {model.source === 'remote'
                        ? t('ai.settings.modelRemote')
                        : t('ai.settings.modelManual')}
                    </span>
                    <button
                      type="button"
                      className="icon-btn danger"
                      aria-label={t('common.delete')}
                      title={t('common.delete')}
                      onClick={() => void removeModel(model)}
                    >
                      <Trash2 />
                    </button>
                  </div>
                ))
              )}
            </div>

            <form
              className="ai-model-add"
              onSubmit={(event) => {
                event.preventDefault()
                void addModel()
              }}
            >
              <input
                value={modelId}
                required
                placeholder={t('ai.settings.modelId')}
                aria-label={t('ai.settings.modelId')}
                onChange={(event) => setModelId(event.target.value)}
              />
              <input
                value={modelName}
                placeholder={t('ai.settings.modelName')}
                aria-label={t('ai.settings.modelName')}
                onChange={(event) => setModelName(event.target.value)}
              />
              <button type="submit" className="ghost">
                <Plus />
                {t('ai.settings.modelAdd')}
              </button>
            </form>
          </>
        ) : null}
      </section>

      <section className="settings-group">
        <h3>{t('ai.settings.features')}</h3>
        <p className="settings-hint ai-settings-hint">{t('ai.settings.featuresHint')}</p>
        <div className="ai-feature-list">
          {AI_FEATURE_KEYS.map((feature) => {
            const config = features.find((item) => item.featureKey === feature)
            const providerId = config?.providerId ?? ''
            const modelOptions = providerId
              ? models.filter((model) => model.providerId === providerId)
              : []
            const reasoning =
              typeof config?.parameters.reasoningEffort === 'string'
                ? config.parameters.reasoningEffort
                : ''
            return (
              <div className="ai-feature-row" key={feature}>
                <span>{t(FEATURE_LABEL[feature])}</span>
                <select
                  value={providerId}
                  aria-label={t('ai.settings.providers')}
                  onChange={(event) => void setFeatureProvider(feature, event.target.value)}
                >
                  <option value="">{t('ai.settings.useDefault')}</option>
                  {providers.map((provider) => (
                    <option key={provider.id} value={provider.id}>
                      {provider.name}
                    </option>
                  ))}
                </select>
                <select
                  value={config?.modelId ?? ''}
                  aria-label={t('ai.settings.models')}
                  disabled={!providerId}
                  onChange={(event) => void setFeatureModel(feature, event.target.value)}
                >
                  <option value="">{t('ai.settings.useDefault')}</option>
                  {modelOptions.map((model) => (
                    <option key={model.id} value={model.modelId}>
                      {model.name}
                    </option>
                  ))}
                </select>
                <select
                  value={reasoning}
                  aria-label={t('ai.settings.reasoning')}
                  onChange={(event) => void setFeatureReasoning(feature, event.target.value)}
                >
                  <option value="">{t('ai.settings.reasoning.followGlobal')}</option>
                  {AI_REASONING_EFFORTS.map((effort) => (
                    <option key={effort} value={effort}>
                      {t(`ai.settings.reasoning.${effort}`)}
                    </option>
                  ))}
                </select>
              </div>
            )
          })}
        </div>
      </section>
    </>
  )
}
