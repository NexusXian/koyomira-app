import type { Condition, Effect, ID, ScriptLineDraft, Variable } from '../../../shared/types'
import type { MessageKey } from '../../../shared/messages'
import type { TFunction } from '../stores/settings'
import { formatRule } from '../utils/branching'

const TYPE_KEY: Record<ScriptLineDraft['type'], MessageKey> = {
  dialogue: 'line.dialogue',
  stage: 'line.stage',
  choice: 'line.choice',
  jump: 'line.jump',
  set: 'line.set'
}

/** One-line summary used by the branch diff and the conflict columns. */
export function describeLine(
  line: ScriptLineDraft,
  t: TFunction,
  speakers: ReadonlyMap<ID, string>,
  scenes: ReadonlyMap<ID, string>,
  variables: ReadonlyMap<ID, Variable>
): { kind: string; text: string } {
  const boolLabel = (value: boolean): string => t(value ? 'variable.true' : 'variable.false')
  const format = (rules: ReadonlyArray<Condition | Effect>): string =>
    rules.map((rule) => formatRule(rule, variables, boolLabel)).join(' · ')

  let text = line.content
  if (line.type === 'choice') {
    text = (line.options ?? [])
      .map((option) => {
        const optionRules = format([...(option.conditions ?? []), ...(option.effects ?? [])])
        return [option.text, optionRules ? `[${optionRules}]` : ''].filter(Boolean).join(' ')
      })
      .filter(Boolean)
      .join(' / ')
  } else if (line.type === 'jump') {
    text = line.jumpTargetChapterId ? (scenes.get(line.jumpTargetChapterId) ?? '?') : ''
  } else if (line.type === 'set') {
    text = format(line.effects ?? [])
  }

  const extra =
    line.type === 'set' ? '' : format([...(line.conditions ?? []), ...(line.effects ?? [])])
  if (text && extra) text += ` [${extra}]`
  if (!text && extra) text = `[${extra}]`

  const kind =
    line.type === 'dialogue'
      ? line.characterId
        ? (speakers.get(line.characterId) ?? t('speaker.none'))
        : line.narration
          ? t('speaker.narration')
          : t('speaker.none')
      : t(TYPE_KEY[line.type])
  const detail =
    line.type === 'dialogue' && line.characterId && line.monologue
      ? `${kind} · ${t('speaker.monologue')}`
      : kind
  return { kind: line.emotionLabel ? `${detail} · ${line.emotionLabel}` : detail, text }
}
