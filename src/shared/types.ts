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

export type ChapterKind = 'chapter' | 'scene'

export type EndingType = 'good' | 'normal' | 'bad' | 'true'

export interface Chapter extends BaseEntity {
  projectId: ID
  parentId: ID | null
  kind: ChapterKind
  title: string
  summary?: string
  orderIndex: number
  wordCount: number
  /** Scenes only: the story ends after this scene. */
  endingType?: EndingType | null
  endingName?: string
  /** Scenes only: this scene starts the named route. */
  routeName?: string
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

export type ScriptLineType = 'dialogue' | 'stage' | 'choice' | 'jump' | 'set'

export type VariableType = 'bool' | 'number'
export type VariableValue = boolean | number

export interface Variable extends BaseEntity {
  projectId: ID
  name: string
  type: VariableType
  defaultValue: VariableValue
  description?: string
  orderIndex: number
}

export interface VariableInput {
  name: string
  type: VariableType
  defaultValue: VariableValue
  description?: string
}

export type ConditionOp = 'eq' | 'ne' | 'gt' | 'ge' | 'lt' | 'le'
export type EffectOp = 'set' | 'add' | 'sub'

export interface Condition {
  variableId: ID
  op: ConditionOp
  value: VariableValue
}

export interface Effect {
  variableId: ID
  op: EffectOp
  value: VariableValue
}

export interface ChoiceOption {
  id: ID
  text: string
  /** null: the story continues after the choice in the same scene. */
  targetChapterId: ID | null
  conditionNote?: string
  /** All must hold for the option to be shown. */
  conditions?: Condition[]
  /** Applied when the option is picked. */
  effects?: Effect[]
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
  /** Jump lines: jump only when all hold; empty means always. */
  conditions?: Condition[]
  /** Set lines: variable changes applied at this point. */
  effects?: Effect[]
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
  /** null clears the field. */
  endingType?: EndingType | null
  endingName?: string | null
  routeName?: string | null
}

export type MoveDirection = 'up' | 'down'

/** One Markdown outline per project. */
export interface Outline extends BaseEntity {
  projectId: ID
  content: string
}
