export type ID = string

export interface BaseEntity {
  id: ID
  createdAt: number
  updatedAt: number
  version: number
}

export interface Project extends BaseEntity {
  title: string
  subtitle?: string
  description?: string
  activeCharacterIds: ID[]
}

export type ChapterKind = 'volume' | 'chapter' | 'scene'

export interface Chapter extends BaseEntity {
  projectId: ID
  parentId: ID | null
  kind: ChapterKind
  title: string
  summary?: string
  orderIndex: number
  wordCount: number
}

export interface Character extends BaseEntity {
  projectId: ID
  name: string
  firstPerson?: string
  speechStyle?: string
  profile?: string
  color: string
  /** data:image/... URL, already downscaled by the renderer. */
  avatar?: string
  orderIndex: number
}

export interface CharacterInput {
  name: string
  firstPerson?: string
  speechStyle?: string
  profile?: string
  color: string
  avatar?: string
}

export type ScriptLineType = 'dialogue' | 'stage' | 'choice' | 'jump'

export interface ChoiceOption {
  id: ID
  text: string
  targetChapterId: ID | null
  conditionNote?: string
}

export interface ScriptLine extends BaseEntity {
  chapterId: ID
  orderIndex: number
  type: ScriptLineType
  characterId?: ID | null
  /** Dialogue spoken in the character's head; only meaningful with a speaker. */
  monologue?: boolean
  emotionLabel?: string | null
  content: string
  stageTag?: string
  options?: ChoiceOption[]
  jumpTargetChapterId?: ID | null
  jumpNote?: string
}

/** Line as edited in the renderer; ordering, timestamps and version are owned by the main process. */
export type ScriptLineDraft = Omit<
  ScriptLine,
  'chapterId' | 'orderIndex' | 'createdAt' | 'updatedAt' | 'version'
>

export type SnapshotReason = 'auto' | 'manual' | 'before_restore'

export interface ChapterSnapshot extends BaseEntity {
  chapterId: ID
  reason: SnapshotReason
  wordCount: number
  linesJson: string
}

export type SnapshotMeta = Omit<ChapterSnapshot, 'linesJson'>

export interface ProjectCreateInput {
  title: string
  subtitle?: string
  description?: string
}

export type ProjectPatch = Partial<ProjectCreateInput>

export interface ChapterCreateInput {
  projectId: ID
  parentId: ID | null
  kind: ChapterKind
  title: string
}

export interface ChapterPatch {
  title?: string
  summary?: string
}

export type MoveDirection = 'up' | 'down'

/** One Markdown outline per project. */
export interface Outline extends BaseEntity {
  projectId: ID
  content: string
}
