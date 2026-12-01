import { generateText, Output } from 'ai'
import { z } from 'zod'
import type { AIChatRequest, AIRoleReportData, AIRoleReportRequest } from '../../shared/ai'
import { AIServiceError, toAIError } from './errors'
import { jsonInstruction } from './prompts'
import { prepareAIRequest } from './service'

const reportSchema = z.object({
  title: z.string().min(1).max(200),
  summary: z.string().min(1).max(2_000),
  sections: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        body: z.string().min(1).max(4_000),
        bullets: z.array(z.string().min(1).max(500)).max(12).optional()
      })
    )
    .min(1)
    .max(12)
})

function toChatRequest(request: AIRoleReportRequest): AIChatRequest {
  return {
    messages: [
      {
        role: 'user',
        content: `Analyse the selected characters using the supplied cards and script appearances.\n\n${jsonInstruction(reportSchema)}`
      }
    ],
    context: request.context,
    feature: request.feature ?? 'character-analysis',
    providerId: request.providerId,
    modelId: request.modelId,
    task: 'role-report',
    taskOptions: { roleFunction: request.roleFunction },
    temperature: 0.4
  }
}

export async function roleReport(request: AIRoleReportRequest): Promise<AIRoleReportData> {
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
        schema: reportSchema,
        name: 'character_report',
        description: 'A structured character analysis report'
      }),
      temperature: 0.4,
      maxOutputTokens: prepared.maxOutputTokens,
      abortSignal: AbortSignal.timeout(prepared.timeoutMs),
      maxRetries: 0
    })
    return result.output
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
