import type { AIFeatureKey, AIToolTask } from '../../../shared/ai'
import type { AIContextReference, AIToolId, AIToolOptions, AIToolResult } from './types'

const CHARACTER_VOICE: ReadonlySet<AIToolId> = new Set([
  'dialoguePolish',
  'voiceTune',
  'multiVersion'
])

const PLOT_TOOLS: ReadonlySet<AIToolId> = new Set([
  'inspiration',
  'sceneIdea',
  'conflict',
  'outlineAdvice',
  'continuity'
])

export function featureForTool(id: AIToolId): AIFeatureKey {
  if (id === 'continue') return 'continue'
  if (CHARACTER_VOICE.has(id)) return 'character-analysis'
  if (PLOT_TOOLS.has(id)) return 'plot-analysis'
  return 'polish'
}

export async function generateToolResults(args: {
  toolId: AIToolId
  input: string
  options: AIToolOptions
  refs: readonly AIContextReference[]
}): Promise<AIToolResult[]> {
  const { toolId, input, options, refs } = args
  const count = Math.max(1, Math.min(3, options.count))
  const refIds = new Set(refs.map((ref) => ref.id))
  const context = refs.map((ref) => ({ type: ref.type, targetId: ref.targetId }))
  if (options.characterId && !refIds.has(`character:${options.characterId}`)) {
    context.push({ type: 'character', targetId: options.characterId })
  }

  const results = await Promise.all(
    Array.from({ length: count }, async (_, index) => {
      const result = await window.api.ai.generate({
        messages: [{ role: 'user', content: input }],
        context: context.slice(0, 200),
        feature: featureForTool(toolId),
        task: toolId as AIToolTask,
        taskOptions: {
          strength: options.strength,
          characterId: options.characterId ?? undefined,
          instruction: options.instruction.trim() || undefined,
          variant: index + 1,
          total: count
        }
      })
      if (!result.ok) throw new Error(result.error.message)
      return { id: crypto.randomUUID(), content: result.text.trim() }
    })
  )
  return results.filter((result) => result.content)
}
