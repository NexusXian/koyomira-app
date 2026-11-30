import { z } from 'zod'
import {
  AI_CONTEXT_TYPES,
  AI_ANALYSIS_TASKS,
  AI_FEATURE_KEYS,
  AI_LIMITS,
  AI_ROLE_REPORT_FUNCTIONS,
  AI_TASKS,
  PROVIDER_PROTOCOLS,
  type AIAnalysisTaskId,
  type AIAnalyzeRequest,
  type AIFeatureKey,
  type AIRoleReportFunction,
  type AIRoleReportRequest,
  type AIChatRequest,
  type AIContextType,
  type AIModelInput,
  type AIModelPatch,
  type AIProviderInput,
  type AIProviderPatch,
  type AITask,
  type ProviderProtocol
} from '../../shared/ai'

const modelId = z
  .string()
  .trim()
  .min(1)
  .max(AI_LIMITS.modelId.max)
  .refine(
    (value) => !Array.from(value).some((char) => char.charCodeAt(0) < 32),
    'Model id contains control characters'
  )

const id = z.string().trim().min(1).max(AI_LIMITS.modelId.max)

const capabilities = z
  .object({
    streaming: z.boolean().optional(),
    tools: z.boolean().optional(),
    vision: z.boolean().optional(),
    reasoning: z.boolean().optional()
  })
  .optional()

const protocol = z.enum(PROVIDER_PROTOCOLS as unknown as [ProviderProtocol, ...ProviderProtocol[]])

export const providerInputSchema = z.object({
  name: z.string().trim().min(1).max(AI_LIMITS.name.max),
  protocol,
  baseURL: z.string().trim().min(1).max(AI_LIMITS.baseURL.max),
  enabled: z.boolean().optional(),
  apiKey: z.string().max(AI_LIMITS.apiKey.max).nullable().optional()
})

export const providerPatchSchema = z.object({
  name: z.string().trim().min(1).max(AI_LIMITS.name.max).optional(),
  protocol: protocol.optional(),
  baseURL: z.string().trim().min(1).max(AI_LIMITS.baseURL.max).optional(),
  enabled: z.boolean().optional(),
  apiKey: z.string().max(AI_LIMITS.apiKey.max).nullable().optional()
})

export const modelInputSchema = z.object({
  modelId,
  name: z.string().trim().max(AI_LIMITS.name.max).optional(),
  capabilities,
  enabled: z.boolean().optional()
})

export const modelPatchSchema = z.object({
  name: z.string().trim().max(AI_LIMITS.name.max).optional(),
  capabilities,
  enabled: z.boolean().optional()
})

const contextType = z.enum(AI_CONTEXT_TYPES as unknown as [AIContextType, ...AIContextType[]])

export const contextRefSchema = z.object({
  type: contextType,
  targetId: id
})

export const chatRequestSchema = z
  .object({
    requestId: z.string().uuid().optional(),
    messages: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant']),
          content: z.string().max(AI_LIMITS.messages.content)
        })
      )
      .min(1)
      .max(AI_LIMITS.messages.max),
    context: z.array(contextRefSchema).max(AI_LIMITS.contextRefs.max).optional(),
    feature: z.enum(AI_FEATURE_KEYS as unknown as [AIFeatureKey, ...AIFeatureKey[]]).optional(),
    task: z.enum(AI_TASKS as unknown as [AITask, ...AITask[]]).optional(),
    taskOptions: z
      .object({
        strength: z.enum(['light', 'standard', 'strong']).optional(),
        characterId: id.optional(),
        instruction: z.string().trim().max(2_000).optional(),
        variant: z.number().int().min(1).max(10).optional(),
        total: z.number().int().min(1).max(10).optional(),
        analysisTask: z.string().max(50).optional(),
        roleFunction: z.string().max(50).optional()
      })
      .optional(),
    providerId: id.nullable().optional(),
    modelId: modelId.nullable().optional(),
    system: z.string().trim().max(AI_LIMITS.system.max).optional(),
    temperature: z.number().min(0).max(2).optional(),
    maxOutputTokens: z.number().int().min(64).max(32_768).optional(),
    timeoutMs: z.number().int().min(5_000).max(600_000).optional()
  })
  .refine((value) => value.messages.some((m) => m.role === 'user' && m.content.trim()), {
    message: 'A non-empty user message is required'
  })

export const featureConfigSchema = z
  .object({
    providerId: id.nullable(),
    modelId: modelId.nullable(),
    parameters: z.record(z.string(), z.unknown()).optional()
  })
  .refine((value) => (value.providerId ? Boolean(value.modelId) : !value.modelId), {
    message: 'Choose both a provider and a model, or clear both'
  })

export const analyzeRequestSchema = z.object({
  taskId: z.enum(AI_ANALYSIS_TASKS as unknown as [AIAnalysisTaskId, ...AIAnalysisTaskId[]]),
  context: z.array(contextRefSchema).min(1).max(AI_LIMITS.contextRefs.max),
  feature: z.enum(AI_FEATURE_KEYS as unknown as [AIFeatureKey, ...AIFeatureKey[]]).optional(),
  providerId: id.nullable().optional(),
  modelId: modelId.nullable().optional()
})

export const roleReportRequestSchema = z.object({
  roleFunction: z.enum(
    AI_ROLE_REPORT_FUNCTIONS as unknown as [AIRoleReportFunction, ...AIRoleReportFunction[]]
  ),
  context: z.array(contextRefSchema).min(1).max(AI_LIMITS.contextRefs.max),
  feature: z.enum(AI_FEATURE_KEYS as unknown as [AIFeatureKey, ...AIFeatureKey[]]).optional(),
  providerId: id.nullable().optional(),
  modelId: modelId.nullable().optional()
})

export type AIFeatureInput = z.infer<typeof featureConfigSchema>

/** Parses renderer input with Zod and reports the first issue in a compact form. */
export function parseAI<T>(schema: z.ZodType<T>, value: unknown, label: string): T {
  const result = schema.safeParse(value)
  if (!result.success) {
    const issue = result.error.issues[0]
    const path = issue?.path.length ? `${issue.path.join('.')}: ` : ''
    throw new Error(`Invalid ${label}: ${path}${issue?.message ?? 'invalid value'}`)
  }
  return result.data
}

export function parseChatRequest(value: unknown): AIChatRequest {
  return parseAI(chatRequestSchema, value, 'AI request')
}

export function parseProviderInput(value: unknown): AIProviderInput {
  return parseAI(providerInputSchema, value, 'provider')
}

export function parseProviderPatch(value: unknown): AIProviderPatch {
  return parseAI(providerPatchSchema, value, 'provider')
}

export function parseModelInput(value: unknown): AIModelInput {
  return parseAI(modelInputSchema, value, 'model')
}

export function parseModelPatch(value: unknown): AIModelPatch {
  return parseAI(modelPatchSchema, value, 'model')
}

export function parseId(value: unknown, label = 'id'): string {
  return parseAI(id, value, label)
}

export function parseFeatureKey(value: unknown): AIFeatureKey {
  return parseAI(
    z.enum(AI_FEATURE_KEYS as unknown as [AIFeatureKey, ...AIFeatureKey[]]),
    value,
    'feature'
  )
}

export function parseFeatureInput(value: unknown): AIFeatureInput {
  return parseAI(featureConfigSchema, value, 'feature config')
}

export function parseAnalyzeRequest(value: unknown): AIAnalyzeRequest {
  return parseAI(analyzeRequestSchema, value, 'analysis request')
}

export function parseRoleReportRequest(value: unknown): AIRoleReportRequest {
  return parseAI(roleReportRequestSchema, value, 'character report request')
}
