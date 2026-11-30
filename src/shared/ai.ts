export type ProviderProtocol = 'openai-compatible' | 'openai' | 'anthropic' | 'custom'

export const PROVIDER_PROTOCOLS: readonly ProviderProtocol[] = [
  'openai-compatible',
  'openai',
  'anthropic',
  'custom'
]

export type ModelSource = 'remote' | 'manual'

export interface ModelCapabilities {
  streaming?: boolean
  tools?: boolean
  vision?: boolean
  reasoning?: boolean
}

export interface AIModel {
  /** Internal row id. */
  id: string
  providerId: string
  /** The id sent to the provider API. */
  modelId: string
  name: string
  source: ModelSource
  capabilities: ModelCapabilities
  enabled: boolean
  createdAt: number
  updatedAt: number
}

export interface AIModelInput {
  modelId: string
  name?: string
  capabilities?: ModelCapabilities
  enabled?: boolean
}

export interface AIModelPatch {
  name?: string
  capabilities?: ModelCapabilities
  enabled?: boolean
}

/** A provider as exposed to the renderer. The API key is never included. */
export interface AIProvider {
  id: string
  name: string
  protocol: ProviderProtocol
  baseURL: string
  enabled: boolean
  hasCredential: boolean
  lastError: string | null
  lastTestedAt: number | null
  createdAt: number
  updatedAt: number
  version: number
}

export interface AIProviderInput {
  name: string
  protocol: ProviderProtocol
  baseURL: string
  enabled?: boolean
  /** undefined keeps the saved key; null or an empty string clears it. */
  apiKey?: string | null
}

export interface AIProviderPatch {
  name?: string
  protocol?: ProviderProtocol
  baseURL?: string
  enabled?: boolean
  apiKey?: string | null
}

export type AIErrorCode =
  | 'PROVIDER_NOT_FOUND'
  | 'MODEL_NOT_FOUND'
  | 'INVALID_API_KEY'
  | 'INVALID_BASE_URL'
  | 'MODEL_DISCOVERY_FAILED'
  | 'CONNECTION_FAILED'
  | 'RATE_LIMITED'
  | 'QUOTA_EXCEEDED'
  | 'REQUEST_TIMEOUT'
  | 'REQUEST_ABORTED'
  | 'UNSUPPORTED_PROTOCOL'
  | 'INVALID_RESPONSE'
  | 'UNKNOWN_ERROR'
  | 'AI_DISABLED'
  | 'CREDENTIAL_STORAGE_FAILED'

/** A serializable error; never contains request headers or API keys. */
export interface AIError {
  code: AIErrorCode
  message: string
  statusCode?: number
  /** Sanitized and truncated provider response detail. */
  detail?: string
  retryable?: boolean
}

export type AIConnectionResult =
  | {
      ok: true
      latencyMs: number
      modelCount: number
      modelsSupported: boolean
      message?: string
    }
  | { ok: false; error: AIError }

export type AIModelDiscoveryResult =
  | {
      ok: true
      models: AIModel[]
      added: number
      updated: number
      disabled: number
    }
  | { ok: false; error: AIError }

export interface TokenUsage {
  inputTokens?: number
  outputTokens?: number
  totalTokens?: number
  reasoningTokens?: number
  cachedInputTokens?: number
}

export interface AIResponse {
  text: string
  usage?: TokenUsage
  finishReason?: string
}

export type AIChatRole = 'user' | 'assistant'

export interface AIChatMessage {
  role: AIChatRole
  content: string
}

export type AIContextType =
  | 'project'
  | 'character'
  | 'chapter'
  | 'scene'
  | 'line'
  | 'outline'
  | 'timeline'
  | 'foreshadowing'
  | 'glossary'
  | 'variable'

export const AI_CONTEXT_TYPES: readonly AIContextType[] = [
  'project',
  'character',
  'chapter',
  'scene',
  'line',
  'outline',
  'timeline',
  'foreshadowing',
  'glossary',
  'variable'
]

export interface AIContextReference {
  type: AIContextType
  targetId: string
}

export type AIFeatureKey =
  | 'chat'
  | 'polish'
  | 'continue'
  | 'character-analysis'
  | 'roleplay'
  | 'plot-analysis'
  | 'chapter-summary'

export const AI_FEATURE_KEYS: readonly AIFeatureKey[] = [
  'chat',
  'polish',
  'continue',
  'character-analysis',
  'roleplay',
  'plot-analysis',
  'chapter-summary'
]

export interface AIFeatureConfig {
  featureKey: AIFeatureKey
  providerId: string | null
  modelId: string | null
  parameters: Record<string, unknown>
  enabled: boolean
  updatedAt: number
}

export const AI_TOOL_TASKS = [
  'polish',
  'expand',
  'condense',
  'rewrite',
  'tone',
  'continue',
  'dialoguePolish',
  'voiceTune',
  'multiVersion',
  'emotion',
  'naturalness',
  'inspiration',
  'sceneIdea',
  'conflict',
  'outlineAdvice',
  'continuity'
] as const

export type AIToolTask = (typeof AI_TOOL_TASKS)[number]

export type AITask =
  | AIToolTask
  | 'character-consistency'
  | 'role-report'
  | 'roleplay'
  | 'plot-analysis'
  | 'chapter-summary'

export const AI_TASKS: readonly AITask[] = [
  ...AI_TOOL_TASKS,
  'character-consistency',
  'role-report',
  'roleplay',
  'plot-analysis',
  'chapter-summary'
]

export interface AITaskOptions {
  strength?: 'light' | 'standard' | 'strong'
  characterId?: string
  instruction?: string
  /** One-based alternative number when the user asked for several versions. */
  variant?: number
  total?: number
  analysisTask?: string
  roleFunction?: string
}

export interface AIChatRequest {
  /** Optional client-generated id; the main process also uses it for stream events. */
  requestId?: string
  messages: AIChatMessage[]
  context?: AIContextReference[]
  feature?: AIFeatureKey
  providerId?: string | null
  modelId?: string | null
  /** Additional instructions from the user; kept separate from system context. */
  system?: string
  task?: AITask
  taskOptions?: AITaskOptions
  temperature?: number
  maxOutputTokens?: number
  timeoutMs?: number
}

export type AIGenerateResult =
  | { ok: true; text: string; usage?: TokenUsage; finishReason?: string }
  | { ok: false; error: AIError }

export const AI_ANALYSIS_TASKS = [
  'logic',
  'characterConsistency',
  'relations',
  'foreshadowing',
  'timeline',
  'pacing',
  'plotHoles'
] as const

export type AIAnalysisTaskId = (typeof AI_ANALYSIS_TASKS)[number]

export type AIAnalysisSeverity = 'critical' | 'warning' | 'suggestion'

export interface AIAnalysisFinding {
  title: string
  description: string
  severity: AIAnalysisSeverity
  references: AIContextReference[]
  suggestions: string[]
  quote?: string
}

export interface AIAnalyzeRequest {
  taskId: AIAnalysisTaskId
  context: AIContextReference[]
  feature?: AIFeatureKey
  providerId?: string | null
  modelId?: string | null
}

export type AIAnalyzeResult =
  { ok: true; findings: AIAnalysisFinding[] } | { ok: false; error: AIError }

export const AI_ROLE_REPORT_FUNCTIONS = ['setting', 'consistency', 'language', 'growth'] as const

export type AIRoleReportFunction = (typeof AI_ROLE_REPORT_FUNCTIONS)[number]

export interface AIRoleReportSection {
  title: string
  body: string
  bullets?: string[]
}

export interface AIRoleReportData {
  title: string
  summary: string
  sections: AIRoleReportSection[]
}

export interface AIRoleReportRequest {
  roleFunction: AIRoleReportFunction
  context: AIContextReference[]
  feature?: AIFeatureKey
  providerId?: string | null
  modelId?: string | null
}

export type AIRoleReportResult =
  { ok: true; report: AIRoleReportData } | { ok: false; error: AIError }

export type AIStreamEvent =
  | { type: 'text-delta'; text: string }
  | { type: 'finish'; usage?: TokenUsage; finishReason?: string }
  | { type: 'error'; error: AIError }

export interface AIStreamEnvelope {
  requestId: string
  event: AIStreamEvent
}

export type AIChatStartResult =
  | { ok: true; requestId: string; providerId: string; modelId: string }
  | { ok: false; error: AIError }

/** How much the model reasons before answering; 'default' leaves it to the provider. */
export type AIReasoningEffort = 'default' | 'none' | 'low' | 'medium' | 'high'

export const AI_REASONING_EFFORTS: readonly AIReasoningEffort[] = [
  'default',
  'none',
  'low',
  'medium',
  'high'
]

export interface AIConfig {
  enabled: boolean
  defaultProviderId: string | null
  defaultModelId: string | null
  reasoningEffort: AIReasoningEffort
  temperature: number
  maxOutputTokens: number
  timeoutMs: number
}

export const AI_LIMITS = {
  name: { max: 120 },
  baseURL: { max: 2048 },
  apiKey: { max: 8192 },
  modelId: { max: 200 },
  messages: { max: 100, content: 100_000 },
  system: { max: 20_000 },
  contextRefs: { max: 200 },
  historyMessages: 40,
  temperature: { min: 0, max: 2 },
  maxOutputTokens: { min: 64, max: 32_768 },
  timeoutMs: { min: 5_000, max: 600_000 }
} as const

export const DEFAULT_AI_CONFIG: AIConfig = {
  enabled: true,
  defaultProviderId: null,
  defaultModelId: null,
  reasoningEffort: 'default',
  temperature: 0.7,
  maxOutputTokens: 2048,
  timeoutMs: 120_000
}
