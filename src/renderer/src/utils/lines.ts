import type { Condition, Effect, ScriptLineDraft } from '../../../shared/types'

/** The editor's drag of a whole line, started from its grip; the data is the line id. */
export const LINE_DRAG_TYPE = 'application/x-koyomira-line'

/** A text selection dragged out of a line; the data names the line and the selected range. */
export const LINE_TEXT_DRAG_TYPE = 'application/x-koyomira-line-text'

export interface LineScope {
  characterIds: ReadonlySet<string>
  sceneIds: ReadonlySet<string>
  variableIds: ReadonlySet<string>
}

/** Drops references a project no longer has, so restored or pasted lines save cleanly. */
export function normalizeDraft(line: ScriptLineDraft, scope: LineScope): ScriptLineDraft {
  const characterId =
    line.characterId && scope.characterIds.has(line.characterId) ? line.characterId : null
  const rules = <T extends Condition | Effect>(list: T[] | undefined): T[] | undefined => {
    const kept = list?.filter((rule) => scope.variableIds.has(rule.variableId))
    return kept?.length ? kept : undefined
  }
  const target = (id: string | null | undefined): string | null =>
    id && scope.sceneIds.has(id) ? id : null
  return {
    ...line,
    characterId,
    monologue: Boolean(characterId && line.monologue),
    narration: Boolean(!characterId && line.narration),
    jumpTargetChapterId: target(line.jumpTargetChapterId),
    conditions: rules(line.conditions),
    effects: rules(line.effects),
    options: line.options?.map((option) => ({
      ...option,
      targetChapterId: target(option.targetChapterId),
      conditions: rules(option.conditions),
      effects: rules(option.effects)
    }))
  }
}

/** A detached copy with a fresh id, ready to be inserted into a scene. */
export function copyLine(line: ScriptLineDraft, scope: LineScope): ScriptLineDraft {
  return normalizeDraft({ ...structuredClone(line), id: crypto.randomUUID() }, scope)
}
