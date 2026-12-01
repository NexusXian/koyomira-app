import { generateText, Output } from 'ai'
import { z } from 'zod'
import type {
  AIAnalysisFinding,
  AIAnalysisTaskId,
  AIAnalyzeRequest,
  AIChatRequest,
  AIContextReference
} from '../../shared/ai'
import { AI_CONTEXT_TYPES } from '../../shared/ai'
import { AIServiceError, toAIError } from './errors'
import { jsonInstruction } from './prompts'
import { prepareAIRequest } from './service'

const findingSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().min(1).max(4_000),
  severity: z.enum(['critical', 'warning', 'suggestion']),
  references: z
    .array(
      z.object({
        type: z.enum(
          AI_CONTEXT_TYPES as unknown as [
            AIContextReference['type'],
            ...AIContextReference['type'][]
          ]
        ),
        targetId: z.string().min(1).max(200)
      })
    )
    .max(12)
    .optional(),
  suggestions: z.array(z.string().min(1).max(1_000)).max(10).optional(),
  quote: z.string().max(2_000).optional()
})

const analysisSchema = z.object({
  findings: z.array(findingSchema).max(8)
})

function toChatRequest(request: AIAnalyzeRequest): AIChatRequest {
  return {
    messages: [
      {
        role: 'user',
        content: `Analyse the supplied project material for the "${request.taskId}" check. Report concrete findings only.\n\n${jsonInstruction(analysisSchema)}`
      }
    ],
    context: request.context,
    feature: request.feature,
    providerId: request.providerId,
    modelId: request.modelId,
    task: request.taskId === 'characterConsistency' ? 'character-consistency' : 'plot-analysis',
    taskOptions: { analysisTask: request.taskId },
    temperature: 0.3
  }
}

function normalize(
  findings: z.infer<typeof analysisSchema>['findings'],
  allowed: Set<string>
): AIAnalysisFinding[] {
  return findings.slice(0, 8).map((finding) => ({
    title: finding.title.trim(),
    description: finding.description.trim(),
    severity: finding.severity,
    references: (finding.references ?? []).filter((ref) =>
      allowed.has(`${ref.type}:${ref.targetId}`)
    ),
    suggestions: (finding.suggestions ?? []).map((item) => item.trim()).filter(Boolean),
    quote: finding.quote?.trim() || undefined
  }))
}

export async function analyzeProject(request: AIAnalyzeRequest): Promise<AIAnalysisFinding[]> {
  try {
    const prepared = prepareAIRequest(toChatRequest(request))
    const result = await generateText({
      model: prepared.model,
      system: prepared.system,
      messages: prepared.messages.map((message) => ({
        role: message.role,
        content: message.content
      })),
      reasoning: prepared.reasoning === 'default' ? undefined : prepared.reasoning,
      output: Output.object({
        schema: analysisSchema,
        name: 'story_analysis',
        description: 'Concrete story findings with references to existing project entities'
      }),
      temperature: 0.3,
      maxOutputTokens: prepared.maxOutputTokens,
      abortSignal: AbortSignal.timeout(prepared.timeoutMs),
      maxRetries: 0
    })
    const allowed = new Set(request.context.map((ref) => `${ref.type}:${ref.targetId}`))
    return normalize(result.output.findings, allowed)
  } catch (error) {
    const aiError = toAIError(error, 'INVALID_RESPONSE')
    throw new AIServiceError(aiError.code, aiError.message, {
      statusCode: aiError.statusCode,
      detail: aiError.detail,
      retryable: aiError.retryable,
      cause: error
    })
  }
}

export type { AIAnalysisTaskId }
