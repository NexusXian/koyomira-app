import type {
  Chapter,
  Character,
  ChapterKind,
  ChapterSnapshot,
  ChoiceOption,
  Condition,
  Effect,
  EndingType,
  Outline,
  Project,
  ScriptLine,
  ScriptLineType,
  SnapshotMeta,
  SnapshotReason,
  Variable,
  VariableType
} from '../../shared/types'

export interface ProjectRow {
  id: string
  title: string
  subtitle: string | null
  description: string | null
  active_character_ids: string
  created_at: number
  updated_at: number
  version: number
}

export interface ChapterRow {
  id: string
  project_id: string
  parent_id: string | null
  kind: ChapterKind
  title: string
  summary: string | null
  order_index: number
  word_count: number
  ending_type: EndingType | null
  ending_name: string | null
  route_name: string | null
  created_at: number
  updated_at: number
  version: number
}

export interface CharacterRow {
  id: string
  project_id: string
  name: string
  first_person: string | null
  speech_style: string | null
  profile: string | null
  color: string
  avatar: string | null
  order_index: number
  created_at: number
  updated_at: number
  version: number
}

export interface LineRow {
  id: string
  chapter_id: string
  order_index: number
  type: ScriptLineType
  character_id: string | null
  monologue: number
  emotion_label: string | null
  content: string
  stage_tag: string | null
  options_json: string | null
  jump_target_chapter_id: string | null
  jump_note: string | null
  conditions_json: string | null
  effects_json: string | null
  created_at: number
  updated_at: number
  version: number
}

export interface SnapshotRow {
  id: string
  chapter_id: string
  reason: SnapshotReason
  word_count: number
  lines_json: string
  created_at: number
  updated_at: number
  version: number
}

export function toProject(r: ProjectRow): Project {
  return {
    id: r.id,
    title: r.title,
    subtitle: r.subtitle ?? undefined,
    description: r.description ?? undefined,
    activeCharacterIds: JSON.parse(r.active_character_ids) as string[],
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    version: r.version
  }
}

export function toChapter(r: ChapterRow): Chapter {
  return {
    id: r.id,
    projectId: r.project_id,
    parentId: r.parent_id,
    kind: r.kind,
    title: r.title,
    summary: r.summary ?? undefined,
    orderIndex: r.order_index,
    wordCount: r.word_count,
    endingType: r.ending_type,
    endingName: r.ending_name ?? undefined,
    routeName: r.route_name ?? undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    version: r.version
  }
}

export function toCharacter(r: CharacterRow): Character {
  return {
    id: r.id,
    projectId: r.project_id,
    name: r.name,
    firstPerson: r.first_person ?? undefined,
    speechStyle: r.speech_style ?? undefined,
    profile: r.profile ?? undefined,
    color: r.color,
    avatar: r.avatar ?? undefined,
    orderIndex: r.order_index,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    version: r.version
  }
}

export function toLine(r: LineRow): ScriptLine {
  return {
    id: r.id,
    chapterId: r.chapter_id,
    orderIndex: r.order_index,
    type: r.type,
    characterId: r.character_id,
    monologue: r.monologue === 1,
    emotionLabel: r.emotion_label,
    content: r.content,
    stageTag: r.stage_tag ?? undefined,
    options: r.options_json ? (JSON.parse(r.options_json) as ChoiceOption[]) : undefined,
    jumpTargetChapterId: r.jump_target_chapter_id,
    jumpNote: r.jump_note ?? undefined,
    conditions: r.conditions_json ? (JSON.parse(r.conditions_json) as Condition[]) : undefined,
    effects: r.effects_json ? (JSON.parse(r.effects_json) as Effect[]) : undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    version: r.version
  }
}

export function toSnapshotMeta(r: Omit<SnapshotRow, 'lines_json'>): SnapshotMeta {
  return {
    id: r.id,
    chapterId: r.chapter_id,
    reason: r.reason,
    wordCount: r.word_count,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    version: r.version
  }
}

export function toSnapshot(r: SnapshotRow): ChapterSnapshot {
  return { ...toSnapshotMeta(r), linesJson: r.lines_json }
}

export interface OutlineRow {
  id: string
  project_id: string
  content: string
  created_at: number
  updated_at: number
  version: number
}

export function toOutline(r: OutlineRow): Outline {
  return {
    id: r.id,
    projectId: r.project_id,
    content: r.content,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    version: r.version
  }
}

export interface VariableRow {
  id: string
  project_id: string
  name: string
  type: VariableType
  default_value: number
  description: string | null
  order_index: number
  created_at: number
  updated_at: number
  version: number
}

export function toVariable(r: VariableRow): Variable {
  return {
    id: r.id,
    projectId: r.project_id,
    name: r.name,
    type: r.type,
    defaultValue: r.type === 'bool' ? r.default_value !== 0 : r.default_value,
    description: r.description ?? undefined,
    orderIndex: r.order_index,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    version: r.version
  }
}
