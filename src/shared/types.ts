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
  /** Project-wide word goal; null when unset. */
  targetWords: number | null
  /** Words to write per day; null when unset. */
  dailyGoal: number | null
}

export type ChapterKind = 'chapter' | 'scene'

export type EndingType = 'good' | 'normal' | 'bad' | 'true'

export type ChapterStatus = 'planned' | 'drafting' | 'revision' | 'completed' | 'archived'

export const CHAPTER_STATUSES: readonly ChapterStatus[] = [
  'planned',
  'drafting',
  'revision',
  'completed',
  'archived'
]

export interface Chapter extends BaseEntity {
  projectId: ID
  parentId: ID | null
  kind: ChapterKind
  title: string
  summary?: string
  /** Writing notes; not part of the script. */
  notes: string
  /** What the scene is meant to do for the story. */
  purpose: string
  status: ChapterStatus
  targetWords: number | null
  /** The story's own time, e.g. "Day 1 · morning". */
  storyTime: string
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
  /** Narration in a dialogue line without a speaker; only meaningful then. */
  narration?: boolean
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

export type ScriptBranchStatus = 'active' | 'archived'

export interface ScriptBranch extends BaseEntity {
  projectId: ID
  name: string
  description: string
  status: ScriptBranchStatus
}

export interface BranchCreateInput {
  name: string
  description?: string
}

export interface BranchPatch {
  name?: string
  description?: string
  status?: ScriptBranchStatus
}

/** A branch plus the scene and line counters shown in the manager. */
export interface BranchSummary extends ScriptBranch {
  sceneCount: number
  changedSceneCount: number
  addedLines: number
  removedLines: number
  changedLines: number
  /** Latest save of a changed scene; null when the branch has no changes. */
  lastEditedAt: number | null
}

/** One scene's independent content inside a branch. */
export interface BranchScene {
  id: ID
  branchId: ID
  chapterId: ID
  baseLines: ScriptLineDraft[]
  lines: ScriptLineDraft[]
  baseUpdatedAt: number
  updatedAt: number
}

export interface BranchMergeResult {
  /** Scenes whose main content was replaced by the branch version. */
  mergedSceneIds: ID[]
  /** Scenes that had conflicts, whether they were resolved to main or branch. */
  conflictedSceneIds: ID[]
  /** Selected scenes with nothing to merge. */
  skippedSceneIds: ID[]
  snapshotIds: ID[]
}

export interface ChapterSnapshot extends BaseEntity {
  chapterId: ID
  reason: SnapshotReason
  wordCount: number
  linesJson: string
}

export type SnapshotMeta = Omit<ChapterSnapshot, 'linesJson'>

/** A snapshot together with the script it holds. */
export interface SnapshotDetail extends SnapshotMeta {
  lines: ScriptLineDraft[]
}

export interface ProjectCreateInput {
  title: string
  subtitle?: string
  description?: string
}

export type ProjectPatch = Partial<ProjectCreateInput> & {
  /** null clears the goal. */
  targetWords?: number | null
  dailyGoal?: number | null
}

export interface ChapterCreateInput {
  projectId: ID
  parentId: ID | null
  kind: ChapterKind
  title: string
}

export interface ChapterPatch {
  title?: string
  summary?: string
  notes?: string
  purpose?: string
  storyTime?: string
  status?: ChapterStatus
  /** null clears the field. */
  targetWords?: number | null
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

/* Search and replace */

export type SearchField =
  | 'line.content'
  | 'line.stageTag'
  | 'line.jumpNote'
  | 'option.text'
  | 'option.conditionNote'
  | 'chapter.title'
  | 'chapter.summary'
  | 'chapter.notes'
  | 'chapter.purpose'
  | 'chapter.storyTime'
  | 'project.title'
  | 'project.subtitle'
  | 'project.description'
  | 'outline'
  | 'character.name'
  | 'character.firstPerson'
  | 'character.speechStyle'
  | 'character.profile'
  | 'variable.name'
  | 'variable.description'
  | 'term.name'
  | 'term.aliases'
  | 'term.description'

export type SearchKind =
  'lines' | 'chapters' | 'project' | 'outline' | 'characters' | 'variables' | 'terms'

export const SEARCH_KINDS: readonly SearchKind[] = [
  'lines',
  'chapters',
  'project',
  'outline',
  'characters',
  'variables',
  'terms'
]

export const FIELD_KIND: Record<SearchField, SearchKind> = {
  'line.content': 'lines',
  'line.stageTag': 'lines',
  'line.jumpNote': 'lines',
  'option.text': 'lines',
  'option.conditionNote': 'lines',
  'chapter.title': 'chapters',
  'chapter.summary': 'chapters',
  'chapter.notes': 'chapters',
  'chapter.purpose': 'chapters',
  'chapter.storyTime': 'chapters',
  'project.title': 'project',
  'project.subtitle': 'project',
  'project.description': 'project',
  outline: 'outline',
  'character.name': 'characters',
  'character.firstPerson': 'characters',
  'character.speechStyle': 'characters',
  'character.profile': 'characters',
  'variable.name': 'variables',
  'variable.description': 'variables',
  'term.name': 'terms',
  'term.aliases': 'terms',
  'term.description': 'terms'
}

export const REPLACEABLE_FIELDS: readonly SearchField[] = [
  'line.content',
  'line.stageTag',
  'line.jumpNote',
  'option.text',
  'option.conditionNote',
  'chapter.title',
  'chapter.summary',
  'chapter.notes',
  'chapter.purpose',
  'chapter.storyTime'
]

export interface SearchScope {
  chapterIds?: ID[]
  lineTypes?: ScriptLineType[]
  kinds?: SearchKind[]
}

export interface SearchInput {
  projectId: ID
  query: string
  caseSensitive?: boolean
  wholeWord?: boolean
  /** The query is a regular expression, optionally written as /pattern/flags. */
  regex?: boolean
  scope?: SearchScope
}

export interface SearchResult {
  /** Chapter owning the text: the scene for line fields; null outside chapters. */
  chapterId: ID | null
  chapterTitle: string
  /** Scene to open when the result is followed. */
  sceneId: ID | null
  lineId?: ID
  lineType?: ScriptLineType
  /** Name of the speaking character, for dialogue lines. */
  speaker?: string
  /** Dialogue line without a speaker, marked as narration. */
  narration?: boolean
  /** The glossary entry a term field belongs to. */
  termId?: ID
  field: SearchField
  /** Full text of the searched field. */
  content: string
  matchStart: number
  matchEnd: number
}

export type ReplaceTargetKind = 'scene' | 'chapter' | 'project'

export interface ReplaceInput extends SearchInput {
  replacement: string
  /** What to replace in; the project when omitted. */
  target?: { kind: ReplaceTargetKind; id?: ID }
}

/** One changed text field: a line text, an option text or a chapter field. */
export interface ReplaceItem {
  chapterId: ID
  chapterTitle: string
  sceneId: ID | null
  lineId?: ID
  field: SearchField
  matches: number
  before: string
  after: string
}

export interface ReplacePreview {
  items: ReplaceItem[]
  /** Number of matches, i.e. the sum of items[].matches. */
  matches: number
  /** Scenes whose lines change; a snapshot is saved for each before replacing. */
  sceneIds: ID[]
}

export interface ReplaceResult {
  matches: number
  /** Number of scenes that received a snapshot. */
  snapshotted: number
}

/* Editing history */

export type HistoryAction = 'edit' | 'insert' | 'delete' | 'move' | 'replace' | 'restore'

export interface HistoryEntry {
  id: ID
  action: HistoryAction
  timestamp: number
  before: unknown
  after: unknown
}

/* Script quality check */

export type IssueSeverity = 'error' | 'warning' | 'info'

export interface ScriptIssue {
  id: string
  ruleId: string
  severity: IssueSeverity
  /** Scene the issue is in; empty for project-wide issues such as an unused character. */
  chapterId: ID
  lineId?: ID
  message: string
  suggestion?: string
  /** Values the message was built from, e.g. the term or the count. */
  detail?: Record<string, string | number>
}

/* Glossary */

export interface Term extends BaseEntity {
  projectId: ID
  name: string
  category: string
  description: string
  /** Other spellings of the term found in the script. */
  aliases: string[]
  /** The spelling to use everywhere; the name when empty. */
  preferredForm: string
  /** Entries and characters this term points at; the terms pointing at it carry their own links. */
  links: TermLink[]
}

export interface TermLink {
  id: ID
  termId: ID
  relatedTermId: ID | null
  characterId: ID | null
  note: string
  createdAt: number
}

export interface TermLinkInput {
  /** Exactly one of the two targets is set. */
  relatedTermId: ID | null
  characterId: ID | null
  note: string
}

export interface TermInput {
  name: string
  category: string
  description: string
  aliases: string[]
  preferredForm: string
  links: TermLinkInput[]
}

export const TERM_CATEGORIES = [
  'person',
  'place',
  'organization',
  'lore',
  'jargon',
  'proper'
] as const

export type TermCategory = (typeof TERM_CATEGORIES)[number]

/* Plot threads (foreshadowing) */

export type PlotThreadStatus = 'open' | 'planned' | 'resolved' | 'abandoned'

export const PLOT_THREAD_STATUSES: readonly PlotThreadStatus[] = [
  'open',
  'planned',
  'resolved',
  'abandoned'
]

export type PlotThreadRelation =
  'first_appearance' | 'planned_resolution' | 'actual_resolution' | 'related'

export interface PlotThreadChapter {
  id: ID
  plotThreadId: ID
  chapterId: ID
  relation: PlotThreadRelation
  createdAt: number
}

export interface PlotThread extends BaseEntity {
  projectId: ID
  title: string
  description: string
  status: PlotThreadStatus
  firstChapterId: ID | null
  plannedChapterId: ID | null
  resolvedChapterId: ID | null
  notes: string
  characterIds: ID[]
  /** Scenes linked to the thread, including the three above. */
  links: PlotThreadChapter[]
}

export interface PlotThreadInput {
  title: string
  description: string
  status: PlotThreadStatus
  firstChapterId: ID | null
  plannedChapterId: ID | null
  resolvedChapterId: ID | null
  notes: string
  characterIds: ID[]
  /** Scenes related to the thread beyond its appearance and resolution. */
  relatedChapterIds: ID[]
}

/* Line annotations */

export type AnnotationStatus = 'open' | 'done'

export const ANNOTATION_STATUSES: readonly AnnotationStatus[] = ['open', 'done']

/** A writer's note on one script line; not part of the script. */
export interface Annotation extends BaseEntity {
  projectId: ID
  /** Scene the annotated line is in. */
  chapterId: ID
  /** Kept after the line is deleted, so the note can be attached to another line. */
  lineId: ID | null
  /** Text of the line as it was when the note was written or last attached. */
  quote: string
  body: string
  status: AnnotationStatus
  /** Scene the note refers to, e.g. where a foreshadowing pays off. */
  linkChapterId: ID | null
  /** Account id of the member who wrote the note; null when signed out or before this was kept. */
  createdBy: number | null
  /** The author's name when the note was written; empty with createdBy. */
  createdByName: string
  /** false once the line is gone; computed when the note is read. */
  anchored: boolean
}

export interface AnnotationInput {
  body: string
  status: AnnotationStatus
  /** null detaches the note from its line. */
  lineId: ID | null
  quote: string
  /** null clears the link. */
  linkChapterId: ID | null
}

/* Script snippets */

/** Reusable block of script lines, e.g. a common exchange or branch structure. */
export interface Snippet extends BaseEntity {
  projectId: ID
  name: string
  category: string
  lines: ScriptLineDraft[]
}

export interface SnippetInput {
  name: string
  category: string
  lines: ScriptLineDraft[]
}

/** One snippet in a portable snippet file. */
export interface SnippetFileEntry {
  name: string
  category: string
  lines: ScriptLineDraft[]
}

/* Writing statistics */

export interface ProjectStats {
  words: number
  chapters: number
  scenes: number
  lines: number
  characters: number
  variables: number
  options: number
  endings: number
}

export interface CharacterStat {
  characterId: ID
  words: number
  lines: number
  scenes: number
  /** Share of all spoken words, from 0 to 1. */
  share: number
}

export interface SceneStat {
  sceneId: ID
  title: string
  /** Title of the parent chapter; empty for scenes at the project root. */
  chapterTitle: string
  words: number
  targetWords: number | null
  status: ChapterStatus
}

export interface DailyStat {
  /** Local date as YYYY-MM-DD. */
  date: string
  words: number
}

export interface StatsOverview {
  project: ProjectStats
  characters: CharacterStat[]
  scenes: SceneStat[]
  /** Words written today. */
  today: number
  targetWords: number | null
  dailyGoal: number | null
}

export interface WritingGoals {
  targetWords: number | null
  dailyGoal: number | null
}

/* Script export */

export type ExportFormat = 'txt' | 'markdown' | 'html' | 'json' | 'pdf' | 'docx'

export const EXPORT_FORMATS: readonly ExportFormat[] = [
  'txt',
  'markdown',
  'html',
  'json',
  'pdf',
  'docx'
]

export interface ExportOptions {
  format: ExportFormat
  /** Chapters and scenes to include; everything when empty. A chapter brings its scenes. */
  chapterIds?: ID[]
  includeChapterTitle: boolean
  includeSceneTitle: boolean
  includeCharacterName: boolean
  /** Mark stage directions and narration as such. */
  includeNarrationMarker: boolean
  includeOptions: boolean
  includeSummary: boolean
}
