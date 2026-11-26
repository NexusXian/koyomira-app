import type {
  Chapter,
  ChoiceOption,
  Condition,
  ConditionOp,
  Effect,
  EffectOp,
  EndingType,
  ID,
  ScriptLineDraft,
  Variable,
  VariableType,
  VariableValue
} from '../../../shared/types'

export const ENDING_TYPES: readonly EndingType[] = ['good', 'normal', 'bad', 'true']
export const ENDING_COLORS: Record<EndingType, string> = {
  good: '#4fae7c',
  normal: '#7a8597',
  bad: '#c2564f',
  true: '#d4a52a'
}

export const CONDITION_OPS: Record<VariableType, readonly ConditionOp[]> = {
  bool: ['eq', 'ne'],
  number: ['eq', 'ne', 'gt', 'ge', 'lt', 'le']
}
export const EFFECT_OPS: Record<VariableType, readonly EffectOp[]> = {
  bool: ['set'],
  number: ['set', 'add', 'sub']
}
export const OP_SYMBOLS: Record<ConditionOp | EffectOp, string> = {
  eq: '=',
  ne: '≠',
  gt: '>',
  ge: '≥',
  lt: '<',
  le: '≤',
  set: '=',
  add: '+=',
  sub: '−='
}

export const newOption = (): ChoiceOption => ({
  id: crypto.randomUUID(),
  text: '',
  targetChapterId: null
})

export const defaultValueFor = (type: VariableType): VariableValue => (type === 'bool' ? true : 0)

/** "好感度 ≥ 3", "告白 = 是"; unknown variables render as "?". */
export function formatRule(
  rule: Condition | Effect,
  variables: ReadonlyMap<ID, Variable>,
  boolLabel: (value: boolean) => string
): string {
  const variable = variables.get(rule.variableId)
  const value = typeof rule.value === 'boolean' ? boolLabel(rule.value) : String(rule.value)
  return `${variable?.name ?? '?'} ${OP_SYMBOLS[rule.op]} ${value}`
}

/** Scenes in reading order: a depth-first walk of the tree, siblings by orderIndex. */
export function scenesInOrder(chapters: readonly Chapter[]): Chapter[] {
  const children = new Map<ID | null, Chapter[]>()
  for (const c of chapters) {
    const list = children.get(c.parentId) ?? []
    list.push(c)
    children.set(c.parentId, list)
  }
  for (const list of children.values()) list.sort((a, b) => a.orderIndex - b.orderIndex)
  const out: Chapter[] = []
  const walk = (parentId: ID | null): void => {
    for (const c of children.get(parentId) ?? []) {
      if (c.kind === 'scene') out.push(c)
      walk(c.id)
    }
  }
  walk(null)
  return out
}

/** Title of the scene's chapter; empty for scenes at the root. */
export function parentPath(chapter: Chapter, byId: ReadonlyMap<ID, Chapter>): string {
  return (chapter.parentId && byId.get(chapter.parentId)?.title) || ''
}

export type FlowEdgeKind = 'choice' | 'jump' | 'next'

export interface FlowEdge {
  id: string
  source: ID
  target: ID
  kind: FlowEdgeKind
  label?: string
  conditional: boolean
}

export type IssueKind =
  | 'brokenTarget'
  | 'missingTarget'
  | 'emptyChoice'
  | 'emptyOption'
  | 'unknownVariable'
  | 'unreachableLines'
  | 'unreachableScene'
  | 'endingBranch'

export interface FlowIssue {
  kind: IssueKind
  chapterId: ID
  lineId?: ID
}

export interface FlowAnalysis {
  scenes: Chapter[]
  startId: ID | null
  edges: FlowEdge[]
  issues: FlowIssue[]
  reachable: Set<ID>
  /** Scenes where the script runs out: no ending, no branch and no next scene. */
  unfinished: Set<ID>
}

/**
 * Follows each scene's lines the way a player would:
 * - a choice whose options all have targets, or an unconditional jump, ends the scene;
 *   later lines are never shown;
 * - a scene that does not end that way continues into the next scene in reading order,
 *   unless it is marked as an ending.
 */
export function analyzeFlow(
  chapters: readonly Chapter[],
  linesByChapter: ReadonlyMap<ID, readonly ScriptLineDraft[]>,
  variables: readonly Variable[]
): FlowAnalysis {
  const scenes = scenesInOrder(chapters)
  const sceneIds = new Set(scenes.map((s) => s.id))
  const variableIds = new Set(variables.map((v) => v.id))
  const edges: FlowEdge[] = []
  const issues: FlowIssue[] = []
  const unfinished = new Set<ID>()

  scenes.forEach((scene, index) => {
    const issue = (kind: IssueKind, lineId?: ID): void => {
      issues.push({ kind, chapterId: scene.id, lineId })
    }
    const checkRules = (lineId: ID, rules: Array<Condition | Effect> | undefined): void => {
      if (rules?.some((r) => !variableIds.has(r.variableId))) issue('unknownVariable', lineId)
    }
    const lines = linesByChapter.get(scene.id) ?? []
    let ended = false
    let exitLineId: ID | undefined

    for (const line of lines) {
      if (ended) {
        issue('unreachableLines', line.id)
        break
      }
      if (line.type === 'choice') {
        const options = line.options ?? []
        if (options.length === 0) issue('emptyChoice', line.id)
        for (const option of options) {
          if (!option.text.trim()) issue('emptyOption', line.id)
          checkRules(line.id, option.conditions)
          checkRules(line.id, option.effects)
          if (!option.targetChapterId) continue
          if (!sceneIds.has(option.targetChapterId)) {
            issue('brokenTarget', line.id)
            continue
          }
          edges.push({
            id: `${line.id}:${option.id}`,
            source: scene.id,
            target: option.targetChapterId,
            kind: 'choice',
            label: option.text.trim() || undefined,
            conditional: Boolean(option.conditions?.length)
          })
        }
        if (options.length > 0 && options.every((o) => o.targetChapterId)) {
          ended = true
          exitLineId = line.id
        }
      } else if (line.type === 'jump') {
        checkRules(line.id, line.conditions)
        const target = line.jumpTargetChapterId
        if (!target) issue('missingTarget', line.id)
        else if (!sceneIds.has(target)) issue('brokenTarget', line.id)
        else {
          edges.push({
            id: line.id,
            source: scene.id,
            target,
            kind: 'jump',
            conditional: Boolean(line.conditions?.length)
          })
        }
        if (target && !line.conditions?.length) {
          ended = true
          exitLineId = line.id
        }
      } else if (line.type === 'set') {
        checkRules(line.id, line.effects)
      }
    }

    // The scene always leaves through the choice or jump, so the marked ending is never reached.
    if (ended && scene.endingType) issue('endingBranch', exitLineId)
    if (!ended && !scene.endingType) {
      const next = scenes[index + 1]
      if (next) {
        edges.push({
          id: `next:${scene.id}`,
          source: scene.id,
          target: next.id,
          kind: 'next',
          conditional: false
        })
      } else {
        unfinished.add(scene.id)
      }
    }
  })

  const startId = scenes[0]?.id ?? null
  const reachable = new Set<ID>()
  if (startId) {
    const outgoing = new Map<ID, ID[]>()
    for (const e of edges) outgoing.set(e.source, [...(outgoing.get(e.source) ?? []), e.target])
    const queue = [startId]
    reachable.add(startId)
    while (queue.length) {
      for (const next of outgoing.get(queue.shift()!) ?? []) {
        if (!reachable.has(next)) {
          reachable.add(next)
          queue.push(next)
        }
      }
    }
  }
  for (const s of scenes) {
    if (!reachable.has(s.id)) issues.push({ kind: 'unreachableScene', chapterId: s.id })
  }

  return { scenes, startId, edges, issues, reachable, unfinished }
}
