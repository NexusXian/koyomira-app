import { getDb } from '../db/client'
import {
  FIELD_KIND,
  REPLACEABLE_FIELDS,
  type Chapter,
  type ChapterPatch,
  type ReplaceInput,
  type ReplaceItem,
  type ReplacePreview,
  type ReplaceResult,
  type SearchField,
  type SearchInput,
  type SearchResult,
  type ScriptLineType,
  type SearchScope
} from '../../shared/types'
import {
  createMatcher,
  fieldLimit,
  findForm,
  replaceLineText,
  replaceMatches,
  termForms,
  type Matcher
} from '../../shared/search'
import { listChapters, updateChapter } from './chapter.service'
import { listCharacters } from './character.service'
import { listLines, saveLines } from './line.service'
import { getOutline } from './outline.service'
import { getTerm, listTerms } from './term.service'
import { listVariables } from './variable.service'
import { getProject } from './project.service'
import { toLine, type LineRow } from './rows'
import { createSnapshot, toDraft } from './snapshot.service'

const MAX_RESULTS = 5000

/** One text field of the project, with enough context to open the place it lives in. */
interface TextDoc {
  field: SearchField
  text: string
  /** The scene for line fields, the chapter itself for chapter fields; null elsewhere. */
  chapterId: string | null
  chapterTitle: string
  sceneId: string | null
  lineId?: string
  lineType?: ScriptLineType
  speaker?: string
  narration?: boolean
  /** The glossary entry a term field belongs to. */
  termId?: string
}

function collectDocs(projectId: string, scope: SearchScope | undefined): TextDoc[] {
  const db = getDb()
  const kinds = scope?.kinds ? new Set(scope.kinds) : null
  // With a chapter scope, only text that lives in those chapters is searched.
  const allowed = scope?.chapterIds ? new Set(scope.chapterIds) : null
  const lineTypes = scope?.lineTypes ? new Set(scope.lineTypes) : null
  const docs: TextDoc[] = []
  const push = (d: TextDoc): void => {
    if (d.text && (!kinds || kinds.has(FIELD_KIND[d.field]))) docs.push(d)
  }
  const characters = listCharacters(projectId)
  const speaker = new Map(characters.map((c) => [c.id, c.name]))

  // Reading order: every node followed by its children.
  const children = new Map<string | null, Chapter[]>()
  for (const c of listChapters(projectId)) {
    children.set(c.parentId, [...(children.get(c.parentId) ?? []), c])
  }
  for (const list of children.values()) list.sort((a, b) => a.orderIndex - b.orderIndex)
  const ordered: Chapter[] = []
  const walk = (parentId: string | null): void => {
    for (const c of children.get(parentId) ?? []) {
      ordered.push(c)
      walk(c.id)
    }
  }
  walk(null)

  const linesOf = new Map<string, LineRow[]>()
  const rows = db
    .prepare(
      `SELECT l.* FROM script_lines l JOIN chapters c ON c.id = l.chapter_id
       WHERE c.project_id = ? ORDER BY l.chapter_id, l.order_index`
    )
    .all(projectId) as LineRow[]
  for (const row of rows) {
    linesOf.set(row.chapter_id, [...(linesOf.get(row.chapter_id) ?? []), row])
  }

  // Each chapter's own text, then its lines, so results group by scene in reading order.
  for (const c of ordered) {
    if (allowed && !allowed.has(c.id)) continue
    const at = {
      chapterId: c.id,
      chapterTitle: c.title,
      sceneId: c.kind === 'scene' ? c.id : null
    }
    push({ field: 'chapter.title', text: c.title, ...at })
    push({ field: 'chapter.summary', text: c.summary ?? '', ...at })
    push({ field: 'chapter.notes', text: c.notes, ...at })
    push({ field: 'chapter.purpose', text: c.purpose, ...at })
    push({ field: 'chapter.storyTime', text: c.storyTime, ...at })
    for (const row of linesOf.get(c.id) ?? []) {
      const line = toLine(row)
      if (lineTypes && !lineTypes.has(line.type)) continue
      const lineAt = {
        ...at,
        lineId: line.id,
        lineType: line.type,
        speaker: line.type === 'dialogue' ? speaker.get(line.characterId ?? '') : undefined,
        narration:
          line.type === 'dialogue' ? Boolean(!line.characterId && line.narration) : undefined
      }
      push({ field: 'line.content', text: line.content, ...lineAt })
      push({ field: 'line.stageTag', text: line.stageTag ?? '', ...lineAt })
      push({ field: 'line.jumpNote', text: line.jumpNote ?? '', ...lineAt })
      for (const option of line.options ?? []) {
        push({ field: 'option.text', text: option.text, ...lineAt })
        push({ field: 'option.conditionNote', text: option.conditionNote ?? '', ...lineAt })
      }
    }
  }

  if (allowed) return docs
  const outside = { chapterId: null, chapterTitle: '', sceneId: null }
  const project = getProject(projectId)
  push({ field: 'project.title', text: project.title, ...outside })
  push({ field: 'project.subtitle', text: project.subtitle ?? '', ...outside })
  push({ field: 'project.description', text: project.description ?? '', ...outside })
  push({ field: 'outline', text: getOutline(projectId)?.content ?? '', ...outside })
  for (const c of characters) {
    push({ field: 'character.name', text: c.name, ...outside })
    push({ field: 'character.firstPerson', text: c.firstPerson ?? '', ...outside })
    push({ field: 'character.speechStyle', text: c.speechStyle ?? '', ...outside })
    push({ field: 'character.profile', text: c.profile ?? '', ...outside })
  }
  for (const v of listVariables(projectId)) {
    push({ field: 'variable.name', text: v.name, ...outside })
    push({ field: 'variable.description', text: v.description ?? '', ...outside })
  }
  for (const term of listTerms(projectId)) {
    const at = { ...outside, termId: term.id }
    push({ field: 'term.name', text: term.name, ...at })
    push({ field: 'term.aliases', text: term.aliases.join('\n'), ...at })
    push({ field: 'term.description', text: term.description, ...at })
  }
  return docs
}

export function searchProject(input: SearchInput): SearchResult[] {
  const matcher = createMatcher(input)
  const results: SearchResult[] = []
  for (const { text, ...doc } of collectDocs(input.projectId, input.scope)) {
    for (const { start, end } of matcher(text)) {
      results.push({ ...doc, content: text, matchStart: start, matchEnd: end })
      if (results.length >= MAX_RESULTS) return results
    }
  }
  return results
}

/** Every mention of a term in the project text, under any of its spellings; its own entry excluded. */
export function termReferences(termId: string): SearchResult[] {
  const term = getTerm(termId)
  const forms = termForms(term).forms
  const results: SearchResult[] = []
  for (const { text, ...doc } of collectDocs(term.projectId, undefined)) {
    if (doc.termId === term.id) continue
    const hits: Array<{ start: number; end: number }> = []
    for (const form of forms) {
      for (const at of findForm(text, form)) hits.push({ start: at, end: at + form.length })
    }
    hits.sort((a, b) => a.start - b.start)
    for (const { start, end } of hits) {
      results.push({ ...doc, content: text, matchStart: start, matchEnd: end })
      if (results.length >= MAX_RESULTS) return results
    }
  }
  return results
}

/** null replaces across the project; otherwise only these chapters (a scene, or a chapter with its scenes). */
function targetChapters(input: ReplaceInput, chapters: Chapter[]): Set<string> | null {
  if (!input.target || input.target.kind === 'project') return null
  const id = input.target.id
  if (!id) throw new Error('Invalid target.id: expected a chapter id')
  const ids = new Set<string>([id])
  if (input.target.kind === 'chapter') {
    for (const c of chapters) if (c.parentId === id) ids.add(c.id)
  }
  return ids
}

interface Plan {
  items: ReplaceItem[]
  matches: number
  matcher: Matcher
  replacement: string
}

/** Computed from the saved script, so callers flush pending edits first. */
function buildPlan(input: ReplaceInput): Plan {
  const matcher = createMatcher(input)
  const target = targetChapters(input, listChapters(input.projectId))
  const items: ReplaceItem[] = []
  let matches = 0
  for (const doc of collectDocs(input.projectId, input.scope)) {
    if (!REPLACEABLE_FIELDS.includes(doc.field) || !doc.chapterId) continue
    if (target && !target.has(doc.chapterId)) continue
    const result = replaceMatches(doc.text, matcher, input.replacement, fieldLimit(doc.field) ?? 0)
    if (!result) continue
    // A title must stay a title.
    if (doc.field === 'chapter.title' && !result.text.trim()) continue
    const { text: before, ...rest } = doc
    items.push({
      ...rest,
      chapterId: doc.chapterId,
      matches: result.count,
      before,
      after: result.text
    })
    matches += result.count
  }
  return { items, matches, matcher, replacement: input.replacement }
}

export function previewReplace(input: ReplaceInput): ReplacePreview {
  const plan = buildPlan(input)
  return {
    items: plan.items,
    matches: plan.matches,
    sceneIds: [...new Set(plan.items.filter((i) => i.lineId).map((i) => i.chapterId))]
  }
}

export function applyReplace(input: ReplaceInput): ReplaceResult {
  const plan = buildPlan(input)
  const db = getDb()
  return db.transaction(() => {
    // The script changes outside the editor, so every touched scene can be rolled back.
    const sceneIds = new Set(plan.items.filter((i) => i.lineId).map((i) => i.chapterId))
    for (const sceneId of sceneIds) createSnapshot(sceneId, 'manual')
    for (const sceneId of sceneIds) {
      const drafts = listLines(sceneId).map(toDraft)
      saveLines(
        sceneId,
        drafts.map((d) => replaceLineText(d, plan.matcher, plan.replacement) ?? d)
      )
    }
    const fields = new Map<string, ReplaceItem[]>()
    for (const item of plan.items) {
      if (item.lineId) continue
      fields.set(item.chapterId, [...(fields.get(item.chapterId) ?? []), item])
    }
    for (const [chapterId, items] of fields) {
      const patch: ChapterPatch = {}
      for (const item of items) {
        if (item.field === 'chapter.title') patch.title = item.after
        else if (item.field === 'chapter.summary') patch.summary = item.after
        else if (item.field === 'chapter.notes') patch.notes = item.after
        else if (item.field === 'chapter.purpose') patch.purpose = item.after
        else if (item.field === 'chapter.storyTime') patch.storyTime = item.after
      }
      updateChapter(chapterId, patch)
    }
    return { matches: plan.matches, snapshotted: sceneIds.size }
  })()
}
