import type {
  Character,
  Condition,
  Effect,
  ID,
  ScriptLine,
  ScriptLineType,
  Variable
} from '../../../shared/types'

/** Words that depend on the interface language. */
export interface ExportLabels {
  language: string
  narrator: string
  stage: string
  choice: string
  jump: string
  set: string
  monologue: string
}

export interface ExportOption {
  text: string
  /** Title of the scene the option leads to; absent when the scene continues. */
  target?: string
}

/** A script line reduced to what text formats need: names instead of ids, rules as text. */
export interface ExportLine {
  type: ScriptLineType
  /** Dialogue or stage text, the choice question, or the jump's note. */
  text: string
  speaker?: string
  monologue?: boolean
  /** A dialogue line without a speaker, marked as narration. */
  narration?: boolean
  emotion?: string
  options?: ExportOption[]
  /** Title of the jump's target scene. */
  target?: string
  /** Conditions of a jump or the changes of a set line. */
  rules?: string[]
}

export interface ExportScene {
  id: ID
  title: string
  summary: string
  lines: ExportLine[]
}

export interface ExportChapter {
  id: ID
  title: string
  scenes: ExportScene[]
}

export interface ExportDoc {
  title: string
  subtitle: string
  /** Chapters with their scenes, in reading order. */
  chapters: ExportChapter[]
  /** Scenes directly under the project. */
  scenes: ExportScene[]
}

export type ExportSerializer = (
  doc: ExportDoc,
  options: ExportOptionsLike,
  labels: ExportLabels
) => string

export interface ExportOptionsLike {
  includeChapterTitle: boolean
  includeSceneTitle: boolean
  includeCharacterName: boolean
  includeNarrationMarker: boolean
  includeOptions: boolean
  includeSummary: boolean
}

const OP_SYMBOLS: Record<string, string> = {
  eq: '=',
  ne: '≠',
  gt: '>',
  ge: '≥',
  lt: '<',
  le: '≤',
  set: '=',
  add: '+=',
  sub: '-='
}

export function formatRule(rule: Condition | Effect, variables: ReadonlyMap<ID, Variable>): string {
  return `${variables.get(rule.variableId)?.name ?? '?'} ${OP_SYMBOLS[rule.op] ?? rule.op} ${String(rule.value)}`
}

export function viewLine(
  line: ScriptLine,
  characters: ReadonlyMap<ID, Character>,
  variables: ReadonlyMap<ID, Variable>,
  titles: ReadonlyMap<ID, string>
): ExportLine {
  const view: ExportLine = { type: line.type, text: line.content }
  const speaker = line.characterId ? characters.get(line.characterId) : undefined
  if (line.type === 'dialogue') {
    if (speaker) view.speaker = speaker.name
    view.monologue = Boolean(speaker && line.monologue)
    view.narration = Boolean(!speaker && line.narration)
    if (line.emotionLabel) view.emotion = line.emotionLabel
  } else if (line.type === 'stage') {
    if (line.stageTag)
      view.text = line.content ? `${line.stageTag}：${line.content}` : line.stageTag
  } else if (line.type === 'choice') {
    view.options = (line.options ?? []).map((o) => ({
      text: o.text,
      target: o.targetChapterId ? titles.get(o.targetChapterId) : undefined
    }))
  } else if (line.type === 'jump') {
    view.target = line.jumpTargetChapterId ? titles.get(line.jumpTargetChapterId) : undefined
    view.text = line.jumpNote ?? ''
    view.rules = line.conditions?.map((r) => formatRule(r, variables))
  } else {
    view.rules = line.effects?.map((r) => formatRule(r, variables))
  }
  return view
}
