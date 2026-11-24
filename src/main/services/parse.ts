import type {
  ChapterKind,
  CharacterInput,
  ChoiceOption,
  ScriptLineDraft,
  ScriptLineType
} from '../../shared/types'
import { arr, nullableStr, obj, oneOf, optBool, optStr, str, title } from './validate'

// Shared by IPC handlers and project import: both receive untrusted data.
export const KINDS: readonly ChapterKind[] = ['volume', 'chapter', 'scene']
const LINE_TYPES: readonly ScriptLineType[] = ['dialogue', 'stage', 'choice', 'jump']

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
    jumpNote: optStr(o.jumpNote, 'jumpNote', 1000)
  }
}

function parseOption(value: unknown): ChoiceOption {
  const o = obj(value, 'option')
  return {
    id: id(o.id, 'option.id'),
    text: str(o.text, 'option.text', 1000),
    targetChapterId: nullableStr(o.targetChapterId, 'option.targetChapterId', 64),
    conditionNote: optStr(o.conditionNote, 'option.conditionNote', 1000)
  }
}
