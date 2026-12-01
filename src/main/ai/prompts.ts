import { z } from 'zod'
import type {
  AIAnalysisTaskId,
  AIRoleReportFunction,
  AITask,
  AITaskOptions,
  AIToolTask
} from '../../shared/ai'
import { AI_ANALYSIS_TASKS, AI_ROLE_REPORT_FUNCTIONS } from '../../shared/ai'

/**
 * OpenAI-compatible servers without json_schema support (DeepSeek, Ollama…) drop the
 * schema the AI SDK attaches to Output.object, so the prompt itself must carry it.
 */
export function jsonInstruction(schema: z.ZodType): string {
  return [
    'Respond with a single JSON object and nothing else, matching this JSON schema:',
    JSON.stringify(z.toJSONSchema(schema))
  ].join('\n')
}

const TOOL_PROMPTS: Record<AIToolTask, string> = {
  polish:
    'Polish the supplied text. Keep its meaning and story intent. Improve rhythm, word choice and clarity. Return only the revised text.',
  expand:
    'Expand the supplied text with concrete sensory detail, action and subtext. Keep every existing story fact. Return only the expanded text.',
  condense:
    'Condense the supplied text. Remove repetition and weak wording while preserving all story facts and intent. Return only the shortened text.',
  rewrite:
    'Rewrite the supplied text so it reads differently but keeps the same story intent and facts. Return only the rewritten text.',
  tone: 'Rewrite the supplied text in a different emotional tone while preserving its meaning. Return only the rewritten text.',
  continue:
    'Continue the supplied script naturally from its final line. Match the established voices and do not repeat earlier text. Return only the continuation.',
  dialoguePolish:
    'Polish the supplied dialogue so it sounds natural and fits the speaking character in the reference material. Preserve its intent. Return only the dialogue.',
  voiceTune:
    'Adjust the supplied dialogue to match the character voice described in the reference material: tone, vocabulary and speech habits. Return only the dialogue.',
  multiVersion:
    'Write an alternative version of the supplied dialogue that fits the character. Keep the same story intent but change the delivery. Return only the dialogue.',
  emotion:
    'Revise the supplied text to strengthen its emotional expression without changing the events. Return only the revised text.',
  naturalness:
    'Make the supplied dialogue sound more natural and spontaneous without changing its meaning or the character. Return only the dialogue.',
  inspiration:
    'Offer one concrete, surprising story idea based on the supplied material. Explain it briefly in two or three sentences.',
  sceneIdea:
    'Propose one concrete scene idea that develops the supplied material. Explain the setup, conflict and turn briefly.',
  conflict:
    'Propose one concrete conflict that fits the supplied material and raises the stakes. Explain it briefly and name what changes.',
  outlineAdvice:
    'Review the supplied outline material and give concrete structural advice. Be specific about what to move, cut or add.',
  continuity:
    'Check the supplied material for continuity problems and point out concrete fixes. Be concise and precise.'
}

const TASK_PROMPTS: Partial<Record<AITask, string>> = {
  ...TOOL_PROMPTS,
  'character-consistency':
    'Check the supplied script against the character cards. Report only concrete inconsistencies about personality, speech, knowledge, behaviour or relationships.',
  'role-report':
    'Analyse the selected characters using the supplied project material. Be concrete and cite scenes or lines when possible.',
  roleplay:
    'Role-play the selected character in a conversation with the user. Stay in character, use the character card, and never change the script.',
  'plot-analysis':
    'Analyse the supplied story material for plot logic, timeline, character knowledge and cause and effect. Report concrete findings.',
  'chapter-summary':
    'Summarise the supplied chapter: main events, character changes, important information, new threads and resolved threads.'
}

const ANALYSIS_PROMPTS: Record<AIAnalysisTaskId, string> = {
  logic:
    'Check plot logic, causality, branching and variable state. Use scene and chapter ids from the reference for every finding.',
  characterConsistency:
    'Check personality, speech style, knowledge and behaviour against the character cards. Cite the scene where the problem appears.',
  relations:
    'Check relationships between characters for contradictions and unexplained changes. Cite the scenes involved.',
  foreshadowing:
    'Find unresolved or inconsistent plot threads and foreshadowing, and note where they were introduced or should pay off.',
  timeline:
    'Check story time, scene order and character locations for contradictions. Cite the scenes involved.',
  pacing:
    'Find scenes or stretches that rush, drag or repeat. Give concrete pacing fixes and cite the scenes.',
  plotHoles:
    'Find unexplained events, missing causes and contradictions. Cite the scenes and state what information is missing.'
}

/** Instructions for one analysis task. */
export function analysisInstruction(taskId: AIAnalysisTaskId): string {
  return ANALYSIS_PROMPTS[taskId]
}

const ROLE_FUNCTION_PROMPTS: Record<AIRoleReportFunction, string> = {
  setting:
    'Give a concrete character-setting review: identity, personality, speech style, background, goals and contradictions in the card itself.',
  consistency:
    'Check the selected characters against their script appearances. Report concrete inconsistencies and cite the scenes.',
  language:
    'Analyse the selected characters’ speech style: tone, vocabulary, habits and whether their lines sound distinct.',
  growth:
    'Analyse the selected characters’ arc: what changes, what stays fixed, and where the change is not earned yet.'
}

/** Instructions for one task, kept apart from the user's text and project data. */
export function taskInstruction(task?: AITask, options?: AITaskOptions): string {
  if (!task) return ''
  const parts = [TASK_PROMPTS[task]].filter(Boolean)
  if (options?.strength) {
    parts.push(
      options.strength === 'light'
        ? 'Keep the revision light and close to the original.'
        : options.strength === 'strong'
          ? 'Revise boldly while preserving the core story intent.'
          : 'Use a balanced amount of revision.'
    )
  }
  if (options?.variant && options?.total) {
    parts.push(
      `This is alternative ${options.variant} of ${options.total}. Make it meaningfully different from the other alternatives.`
    )
  }
  if (options?.instruction) {
    parts.push(`<user_instruction>${options.instruction}</user_instruction>`)
  }
  if (
    options?.analysisTask &&
    AI_ANALYSIS_TASKS.includes(options.analysisTask as AIAnalysisTaskId)
  ) {
    parts.push(ANALYSIS_PROMPTS[options.analysisTask as AIAnalysisTaskId])
    parts.push(
      'Return up to eight findings. Each finding needs a concrete title, a description, a severity, the scene or character references that support it, and actionable suggestions.'
    )
  }
  if (
    options?.roleFunction &&
    AI_ROLE_REPORT_FUNCTIONS.includes(options.roleFunction as AIRoleReportFunction)
  ) {
    parts.push(ROLE_FUNCTION_PROMPTS[options.roleFunction as AIRoleReportFunction])
  }
  return parts.join('\n')
}
