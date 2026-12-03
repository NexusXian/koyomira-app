import { createMatcher, TEXT_LIMITS } from '../../shared/search'
import {
  ANNOTATION_STATUSES,
  CHAPTER_STATUSES,
  EXPORT_FORMATS,
  PLOT_THREAD_STATUSES,
  SEARCH_KINDS,
  type AnnotationInput,
  type BranchCreateInput,
  type BranchPatch,
  type ChapterPatch,
  type ChapterKind,
  type CharacterInput,
  type ChoiceOption,
  type Condition,
  type ConditionOp,
  type Effect,
  type EffectOp,
  type EndingType,
  type ExportOptions,
  type PlotThreadInput,
  type ReplaceInput,
  type ReplaceTargetKind,
  type ScriptBranchStatus,
  type ScriptLineDraft,
  type ScriptLineType,
  type SearchInput,
  type SnippetInput,
  type TermInput,
  type TermLinkInput,
  type VariableInput,
  type VariableType,
  type VariableValue,
  type WritingGoals
} from '../../shared/types'
import {
  arr,
  bool,
  nullableStr,
  obj,
  oneOf,
  optBool,
  optNatural,
  optNullableStr,
  optStr,
  str,
  title
} from './validate'

// Shared by IPC handlers and project import: both receive untrusted data.
export const KINDS: readonly ChapterKind[] = ['chapter', 'scene']
export const LINE_TYPES: readonly ScriptLineType[] = ['dialogue', 'stage', 'choice', 'jump', 'set']
export const ENDING_TYPES: readonly EndingType[] = ['good', 'normal', 'bad', 'true']
const BRANCH_STATUSES: readonly ScriptBranchStatus[] = ['active', 'archived']
const VARIABLE_TYPES: readonly VariableType[] = ['bool', 'number']
const CONDITION_OPS: readonly ConditionOp[] = ['eq', 'ne', 'gt', 'ge', 'lt', 'le']
const EFFECT_OPS: readonly EffectOp[] = ['set', 'add', 'sub']
const REPLACE_TARGET_KINDS: readonly ReplaceTargetKind[] = ['scene', 'chapter', 'project']
const MAX_RULES = 50
// Variable names follow identifier rules so they export cleanly to script engines.
const VARIABLE_NAME = /^[A-Za-z_\u3040-\u30ff\u3400-\u9fff][\w\u3040-\u30ff\u3400-\u9fff]*$/

export const id = (v: unknown, field = 'id'): string => str(v, field, 64)

export const OUTLINE_MAX_LENGTH = 1_000_000
const AVATAR_MAX_LENGTH = 2_000_000
const AVATAR_PATTERN = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/

export function parseCharacter(value: unknown): CharacterInput {
  const o = obj(value, 'character')
  const color = str(o.color, 'color', 16)
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) throw new Error('Invalid color: expected #rrggbb')
  return {
    name: title(o.name, 'name'),
    firstPerson: optStr(o.firstPerson, 'firstPerson', 50),
    speechStyle: optStr(o.speechStyle, 'speechStyle', 2000),
    profile: optStr(o.profile, 'profile', 10000),
    color,
    avatar: parseAvatar(o.avatar)
  }
}

export function parseAvatar(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined
  const avatar = str(value, 'avatar', AVATAR_MAX_LENGTH)
  if (!AVATAR_PATTERN.test(avatar))
    throw new Error('Invalid avatar: expected png/jpeg/webp data URL')
  return avatar
}

export function parseDraft(value: unknown, index: number): ScriptLineDraft {
  const o = obj(value, `lines[${index}]`)
  return {
    id: id(o.id, `lines[${index}].id`),
    type: oneOf(o.type, LINE_TYPES, `lines[${index}].type`),
    characterId: nullableStr(o.characterId, 'characterId', 64),
    monologue: optBool(o.monologue, 'monologue'),
    narration: optBool(o.narration, 'narration'),
    emotionLabel: nullableStr(o.emotionLabel, 'emotionLabel', 100),
    content: str(o.content, 'content', TEXT_LIMITS.content),
    stageTag: optStr(o.stageTag, 'stageTag', TEXT_LIMITS.stageTag),
    options: o.options === undefined ? undefined : arr(o.options, 'options', 100).map(parseOption),
    jumpTargetChapterId: nullableStr(o.jumpTargetChapterId, 'jumpTargetChapterId', 64),
    jumpNote: optStr(o.jumpNote, 'jumpNote', TEXT_LIMITS.jumpNote),
    conditions: parseRules(o.conditions, 'conditions', parseCondition),
    effects: parseRules(o.effects, 'effects', parseEffect)
  }
}

function parseRules<T>(value: unknown, field: string, parse: (v: unknown) => T): T[] | undefined {
  return value === undefined ? undefined : arr(value, field, MAX_RULES).map(parse)
}

function parseValue(value: unknown, field: string): VariableValue {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number' && Number.isFinite(value)) return value
  throw new Error(`Invalid ${field}: expected boolean or finite number`)
}

function parseCondition(value: unknown): Condition {
  const o = obj(value, 'condition')
  return {
    variableId: id(o.variableId, 'condition.variableId'),
    op: oneOf(o.op, CONDITION_OPS, 'condition.op'),
    value: parseValue(o.value, 'condition.value')
  }
}

function parseEffect(value: unknown): Effect {
  const o = obj(value, 'effect')
  return {
    variableId: id(o.variableId, 'effect.variableId'),
    op: oneOf(o.op, EFFECT_OPS, 'effect.op'),
    value: parseValue(o.value, 'effect.value')
  }
}

export function parseVariable(value: unknown): VariableInput {
  const o = obj(value, 'variable')
  const name = title(o.name, 'name')
  if (name.length > 64 || !VARIABLE_NAME.test(name)) {
    throw new Error('Invalid variable name: use letters, digits and _, not starting with a digit')
  }
  const type = oneOf(o.type, VARIABLE_TYPES, 'type')
  const defaultValue = parseValue(o.defaultValue, 'defaultValue')
  if (typeof defaultValue !== (type === 'bool' ? 'boolean' : 'number')) {
    throw new Error(`Invalid defaultValue: expected ${type === 'bool' ? 'boolean' : 'number'}`)
  }
  return { name, type, defaultValue, description: optStr(o.description, 'description', 2000) }
}

function parseOption(value: unknown): ChoiceOption {
  const o = obj(value, 'option')
  return {
    id: id(o.id, 'option.id'),
    text: str(o.text, 'option.text', TEXT_LIMITS.optionText),
    targetChapterId: nullableStr(o.targetChapterId, 'option.targetChapterId', 64),
    conditionNote: optStr(o.conditionNote, 'option.conditionNote', TEXT_LIMITS.optionNote),
    conditions: parseRules(o.conditions, 'option.conditions', parseCondition),
    effects: parseRules(o.effects, 'option.effects', parseEffect)
  }
}

export function parseChapterPatch(value: unknown): ChapterPatch {
  const o = obj(value, 'patch')
  const patch: ChapterPatch = {}
  if (o.title !== undefined) patch.title = title(o.title, 'title')
  const summary = optStr(o.summary, 'summary', TEXT_LIMITS.chapterText)
  if (summary !== undefined) patch.summary = summary
  const notes = optStr(o.notes, 'notes', TEXT_LIMITS.chapterText)
  if (notes !== undefined) patch.notes = notes
  const purpose = optStr(o.purpose, 'purpose', TEXT_LIMITS.chapterText)
  if (purpose !== undefined) patch.purpose = purpose
  const storyTime = optStr(o.storyTime, 'storyTime', 200)
  if (storyTime !== undefined) patch.storyTime = storyTime
  if (o.status !== undefined) patch.status = oneOf(o.status, CHAPTER_STATUSES, 'status')
  const targetWords = optNatural(o.targetWords, 'targetWords')
  if (targetWords !== undefined) patch.targetWords = targetWords
  if (o.endingType !== undefined) {
    patch.endingType =
      o.endingType === null ? null : oneOf(o.endingType, ENDING_TYPES, 'endingType')
  }
  const endingName = optNullableStr(o.endingName, 'endingName', 100)
  if (endingName !== undefined) patch.endingName = endingName
  const routeName = optNullableStr(o.routeName, 'routeName', 100)
  if (routeName !== undefined) patch.routeName = routeName
  return patch
}

export function parseBranchInput(value: unknown): BranchCreateInput {
  const o = obj(value, 'branch')
  return {
    name: title(o.name, 'name'),
    description: optStr(o.description, 'description', 5000)
  }
}

export function parseBranchPatch(value: unknown): BranchPatch {
  const o = obj(value, 'patch')
  const patch: BranchPatch = {}
  if (o.name !== undefined) patch.name = title(o.name, 'name')
  const description = optStr(o.description, 'description', 5000)
  if (description !== undefined) patch.description = description
  if (o.status !== undefined) patch.status = oneOf(o.status, BRANCH_STATUSES, 'status')
  return patch
}

export function parseLines(value: unknown): ScriptLineDraft[] {
  return arr(value, 'lines').map(parseDraft)
}

export function parseIds(value: unknown, field: string): string[] {
  return arr(value, field).map((v) => id(v, field))
}

export function parseMergeResolutions(value: unknown): Record<string, 'main' | 'branch'> {
  const o = obj(value, 'resolutions')
  const out: Record<string, 'main' | 'branch'> = {}
  for (const [key, decision] of Object.entries(o)) {
    out[id(key, 'resolution id')] = oneOf(decision, ['main', 'branch'] as const, 'resolution')
  }
  return out
}

export function parseSearchInput(value: unknown): SearchInput {
  const o = obj(value, 'input')
  const input: SearchInput = {
    projectId: id(o.projectId, 'projectId'),
    query: str(o.query, 'query', 10_000),
    caseSensitive: optBool(o.caseSensitive, 'caseSensitive'),
    wholeWord: optBool(o.wholeWord, 'wholeWord'),
    regex: optBool(o.regex, 'regex')
  }
  if (o.scope !== undefined) {
    const s = obj(o.scope, 'scope')
    const ids = (field: string): string[] | undefined =>
      s[field] === undefined ? undefined : arr(s[field], field).map((v) => id(v, field))
    input.scope = {
      chapterIds: ids('chapterIds'),
      lineTypes:
        s.lineTypes === undefined
          ? undefined
          : arr(s.lineTypes, 'lineTypes', 10).map((v) => oneOf(v, LINE_TYPES, 'lineTypes')),
      kinds:
        s.kinds === undefined
          ? undefined
          : arr(s.kinds, 'kinds', 10).map((v) => oneOf(v, SEARCH_KINDS, 'kinds'))
    }
  }
  // A pattern JavaScript rejects fails here, once, instead of on every search.
  if (input.regex) createMatcher({ ...input, regex: true })
  return input
}

export function parseReplaceInput(value: unknown): ReplaceInput {
  const o = obj(value, 'input')
  const input: ReplaceInput = {
    ...parseSearchInput(value),
    replacement: str(o.replacement, 'replacement', 10_000)
  }
  if (o.target !== undefined) {
    const t = obj(o.target, 'target')
    input.target = {
      kind: oneOf(t.kind, REPLACE_TARGET_KINDS, 'target.kind'),
      id: t.id === undefined ? undefined : id(t.id, 'target.id')
    }
  }
  return input
}

function parseTermLink(value: unknown, index: number): TermLinkInput {
  const field = `links[${index}]`
  const o = obj(value, field)
  const relatedTermId = nullableStr(o.relatedTermId, `${field}.relatedTermId`, 64)
  const characterId = nullableStr(o.characterId, `${field}.characterId`, 64)
  if (Boolean(relatedTermId) === Boolean(characterId)) {
    throw new Error(`Invalid ${field}: expected a term or a character`)
  }
  return {
    relatedTermId,
    characterId,
    note: (optStr(o.note, `${field}.note`, 500) ?? '').trim()
  }
}

export function parseTerm(value: unknown): TermInput {
  const o = obj(value, 'term')
  const category = str(o.category, 'category', 50).trim()
  if (!category) throw new Error('Invalid category: must not be empty')
  const aliases =
    o.aliases === undefined
      ? []
      : arr(o.aliases, 'aliases', 50)
          .map((v, i) => str(v, `aliases[${i}]`, 200).trim())
          .filter(Boolean)
  return {
    name: title(o.name, 'name'),
    category,
    description: optStr(o.description, 'description', 5000) ?? '',
    aliases: [...new Set(aliases)],
    preferredForm: (optStr(o.preferredForm, 'preferredForm', 200) ?? '').trim(),
    links: o.links === undefined ? [] : arr(o.links, 'links', 200).map(parseTermLink)
  }
}

export function parseThread(value: unknown): PlotThreadInput {
  const o = obj(value, 'thread')
  const ids = (field: string, max: number): string[] =>
    o[field] === undefined ? [] : arr(o[field], field, max).map((v) => id(v, field))
  return {
    title: title(o.title, 'title'),
    description: optStr(o.description, 'description', 5000) ?? '',
    status: o.status === undefined ? 'open' : oneOf(o.status, PLOT_THREAD_STATUSES, 'status'),
    firstChapterId: nullableStr(o.firstChapterId, 'firstChapterId', 64),
    plannedChapterId: nullableStr(o.plannedChapterId, 'plannedChapterId', 64),
    resolvedChapterId: nullableStr(o.resolvedChapterId, 'resolvedChapterId', 64),
    notes: optStr(o.notes, 'notes', 5000) ?? '',
    characterIds: ids('characterIds', 100),
    relatedChapterIds: ids('relatedChapterIds', 500)
  }
}

export function parseAnnotation(value: unknown): AnnotationInput {
  const o = obj(value, 'annotation')
  const body = str(o.body, 'body', 5000).trim()
  if (!body) throw new Error('Invalid body: must not be empty')
  return {
    body,
    status: o.status === undefined ? 'open' : oneOf(o.status, ANNOTATION_STATUSES, 'status'),
    lineId: nullableStr(o.lineId, 'lineId', 64),
    quote: optStr(o.quote, 'quote', 500) ?? '',
    linkChapterId: nullableStr(o.linkChapterId, 'linkChapterId', 64)
  }
}

export function parseSnippet(value: unknown): SnippetInput {
  const o = obj(value, 'snippet')
  const lines = arr(o.lines, 'lines', 500).map(parseDraft)
  if (!lines.length) throw new Error('Invalid snippet: needs at least one line')
  return {
    name: title(o.name, 'name'),
    category: optStr(o.category, 'category', 50)?.trim() ?? '',
    lines
  }
}

export function parseExportOptions(value: unknown): ExportOptions {
  const o = obj(value, 'options')
  return {
    format: oneOf(o.format, EXPORT_FORMATS, 'format'),
    chapterIds:
      o.chapterIds === undefined
        ? undefined
        : arr(o.chapterIds, 'chapterIds').map((v) => id(v, 'chapterIds')),
    includeChapterTitle: bool(o.includeChapterTitle, 'includeChapterTitle'),
    includeSceneTitle: bool(o.includeSceneTitle, 'includeSceneTitle'),
    includeCharacterName: bool(o.includeCharacterName, 'includeCharacterName'),
    includeNarrationMarker: bool(o.includeNarrationMarker, 'includeNarrationMarker'),
    includeOptions: bool(o.includeOptions, 'includeOptions'),
    includeSummary: bool(o.includeSummary, 'includeSummary')
  }
}

export function parseGoals(value: unknown): WritingGoals {
  const o = obj(value, 'goals')
  return {
    targetWords: optNatural(o.targetWords, 'targetWords') ?? null,
    dailyGoal: optNatural(o.dailyGoal, 'dailyGoal') ?? null
  }
}
