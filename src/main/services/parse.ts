import type {
  ChapterKind,
  CharacterInput,
  ChoiceOption,
  Condition,
  ConditionOp,
  Effect,
  EffectOp,
  EndingType,
  ScriptLineDraft,
  ScriptLineType,
  VariableInput,
  VariableType,
  VariableValue
} from '../../shared/types'
import { arr, nullableStr, obj, oneOf, optBool, optStr, str, title } from './validate'

// Shared by IPC handlers and project import: both receive untrusted data.
export const KINDS: readonly ChapterKind[] = ['chapter', 'scene']
const LINE_TYPES: readonly ScriptLineType[] = ['dialogue', 'stage', 'choice', 'jump', 'set']
export const ENDING_TYPES: readonly EndingType[] = ['good', 'normal', 'bad', 'true']
const VARIABLE_TYPES: readonly VariableType[] = ['bool', 'number']
const CONDITION_OPS: readonly ConditionOp[] = ['eq', 'ne', 'gt', 'ge', 'lt', 'le']
const EFFECT_OPS: readonly EffectOp[] = ['set', 'add', 'sub']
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

function parseAvatar(value: unknown): string | undefined {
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
    emotionLabel: nullableStr(o.emotionLabel, 'emotionLabel', 100),
    content: str(o.content, 'content'),
    stageTag: optStr(o.stageTag, 'stageTag', 100),
    options: o.options === undefined ? undefined : arr(o.options, 'options', 100).map(parseOption),
    jumpTargetChapterId: nullableStr(o.jumpTargetChapterId, 'jumpTargetChapterId', 64),
    jumpNote: optStr(o.jumpNote, 'jumpNote', 1000),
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
    text: str(o.text, 'option.text', 1000),
    targetChapterId: nullableStr(o.targetChapterId, 'option.targetChapterId', 64),
    conditionNote: optStr(o.conditionNote, 'option.conditionNote', 1000),
    conditions: parseRules(o.conditions, 'option.conditions', parseCondition),
    effects: parseRules(o.effects, 'option.effects', parseEffect)
  }
}
