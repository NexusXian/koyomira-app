import type {
  Annotation,
  AnnotationStatus,
  Chapter,
  Character,
  ChapterKind,
  ChapterSnapshot,
  ChapterStatus,
  ChoiceOption,
  Condition,
  Effect,
  EndingType,
  Outline,
  PlotThread,
  PlotThreadChapter,
  PlotThreadRelation,
  PlotThreadStatus,
  Project,
  ScriptBranch,
  ScriptBranchStatus,
  ScriptLine,
  ScriptLineType,
  SnapshotMeta,
  SnapshotReason,
  Snippet,
  Term,
  TermLink,
  Variable,
  VariableType
} from '../../shared/types'

export interface ProjectRow {
  id: string
  title: string
  subtitle: string | null
  description: string | null
  active_character_ids: string
  target_words: number | null
  daily_goal: number | null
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
  notes: string
  purpose: string
  status: ChapterStatus
  target_words: number | null
  story_time: string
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
  narration: number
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
    targetWords: r.target_words,
    dailyGoal: r.daily_goal,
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
    notes: r.notes,
    purpose: r.purpose,
    status: r.status,
    targetWords: r.target_words,
    storyTime: r.story_time,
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
    narration: r.narration === 1,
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

export interface BranchRow {
  id: string
  project_id: string
  name: string
  description: string
  status: ScriptBranchStatus
  created_at: number
  updated_at: number
  version: number
}

export function toBranch(r: BranchRow): ScriptBranch {
  return {
    id: r.id,
    projectId: r.project_id,
    name: r.name,
    description: r.description,
    status: r.status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    version: r.version
  }
}

export interface BranchSceneRow {
  id: string
  branch_id: string
  chapter_id: string
  base_lines_json: string
  lines_json: string
  base_updated_at: number
  updated_at: number
  version: number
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

export interface TermRow {
  id: string
  project_id: string
  name: string
  category: string
  description: string
  aliases: string
  preferred_form: string
  created_at: number
  updated_at: number
  version: number
}

export interface TermLinkRow {
  id: string
  term_id: string
  related_term_id: string | null
  character_id: string | null
  note: string
  created_at: number
}

export function toTermLink(r: TermLinkRow): TermLink {
  return {
    id: r.id,
    termId: r.term_id,
    relatedTermId: r.related_term_id,
    characterId: r.character_id,
    note: r.note,
    createdAt: r.created_at
  }
}

export function toTerm(r: TermRow, links: TermLinkRow[]): Term {
  return {
    id: r.id,
    projectId: r.project_id,
    name: r.name,
    category: r.category,
    description: r.description,
    aliases: JSON.parse(r.aliases) as string[],
    preferredForm: r.preferred_form,
    links: links.map(toTermLink),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    version: r.version
  }
}

export interface PlotThreadRow {
  id: string
  project_id: string
  title: string
  description: string
  status: PlotThreadStatus
  first_chapter_id: string | null
  planned_chapter_id: string | null
  resolved_chapter_id: string | null
  notes: string
  character_ids: string
  created_at: number
  updated_at: number
  version: number
}

export interface PlotThreadLinkRow {
  id: string
  plot_thread_id: string
  chapter_id: string
  relation: PlotThreadRelation
  created_at: number
}

export function toThreadLink(r: PlotThreadLinkRow): PlotThreadChapter {
  return {
    id: r.id,
    plotThreadId: r.plot_thread_id,
    chapterId: r.chapter_id,
    relation: r.relation,
    createdAt: r.created_at
  }
}

export function toThread(r: PlotThreadRow, links: PlotThreadLinkRow[]): PlotThread {
  return {
    id: r.id,
    projectId: r.project_id,
    title: r.title,
    description: r.description,
    status: r.status,
    firstChapterId: r.first_chapter_id,
    plannedChapterId: r.planned_chapter_id,
    resolvedChapterId: r.resolved_chapter_id,
    notes: r.notes,
    characterIds: JSON.parse(r.character_ids) as string[],
    links: links.map(toThreadLink),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    version: r.version
  }
}

export interface AnnotationRow {
  id: string
  project_id: string
  chapter_id: string
  line_id: string | null
  quote: string
  body: string
  status: AnnotationStatus
  link_chapter_id: string | null
  created_by: number | null
  created_by_name: string
  created_at: number
  updated_at: number
  version: number
  /** 1 while the annotated line exists; not a column. */
  anchored: number
}

export function toAnnotation(r: AnnotationRow): Annotation {
  return {
    id: r.id,
    projectId: r.project_id,
    chapterId: r.chapter_id,
    lineId: r.line_id,
    quote: r.quote,
    body: r.body,
    status: r.status,
    linkChapterId: r.link_chapter_id,
    createdBy: r.created_by,
    createdByName: r.created_by_name,
    anchored: r.anchored === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    version: r.version
  }
}

export interface SnippetRow {
  id: string
  project_id: string
  name: string
  category: string
  lines_json: string
  created_at: number
  updated_at: number
  version: number
}

export function toSnippet(r: SnippetRow): Snippet {
  return {
    id: r.id,
    projectId: r.project_id,
    name: r.name,
    category: r.category,
    lines: JSON.parse(r.lines_json) as Snippet['lines'],
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    version: r.version
  }
}
