import { randomUUID } from 'crypto'
import { getDb } from '../db/client'
import type {
  ChapterKind,
  ChapterStatus,
  Condition,
  Effect,
  EndingType,
  PlotThreadInput,
  Project,
  ScriptLineDraft,
  TermLinkInput
} from '../../shared/types'
import { CHAPTER_STATUSES } from '../../shared/types'
import { createAnnotation, listAnnotations, type AnnotationAuthor } from './annotation.service'
import { createChapter, listChapters, updateChapter } from './chapter.service'
import { createCharacter, listCharacters } from './character.service'
import { listLines, saveLines } from './line.service'
import { getOutline, saveOutline } from './outline.service'
import {
  ENDING_TYPES,
  KINDS,
  OUTLINE_MAX_LENGTH,
  id,
  parseAnnotation,
  parseCharacter,
  parseDraft,
  parseTerm,
  parseThread,
  parseVariable
} from './parse'
import { createProject, getProject, updateProject } from './project.service'
import { createTerm, listTerms, setTermLinks } from './term.service'
import { createThread, listThreads } from './thread.service'
import {
  arr,
  nullableStr,
  obj,
  oneOf,
  optNatural,
  optStr,
  positiveInt,
  str,
  title
} from './validate'
import { createVariable, listVariables } from './variable.service'

export const PROJECT_FILE_EXTENSION = 'koyomira'
const FORMAT = 'koyomira-project'
// Version 2 adds variables, conditions/effects and ending/route markers; version 3 replaces volumes
// with chapters; version 4 adds scene notes and status, goals, terms and plot threads; version 5
// adds line annotations; version 6 separates narration from "no speaker"; version 7 gives terms
// ids and links between them and characters. All import.
// Notes may carry their author from version 7 on; the fields are optional, so the version stays.
const FORMAT_VERSION = 7
const READABLE_VERSIONS = [1, 2, 3, 4, 5, 6, 7]

interface FileChapter {
  id: string
  parentId: string | null
  /** 'volume' only appears in files older than version 3. */
  kind: ChapterKind | 'volume'
  title: string
  summary?: string
  notes: string
  purpose: string
  status: ChapterStatus
  targetWords: number | null
  storyTime: string
  orderIndex: number
  endingType?: EndingType | null
  endingName?: string
  routeName?: string
}

/** A chapter of the tree that gets stored: the volumes of an older file are gone. */
type TreeChapter = FileChapter & { kind: ChapterKind }

export function exportProject(projectId: string): string {
  const project = getProject(projectId)
  const chapters = listChapters(projectId)
  const lines: Record<string, ScriptLineDraft[]> = {}
  for (const c of chapters) {
    lines[c.id] = listLines(c.id).map((l) => ({
      id: l.id,
      type: l.type,
      characterId: l.characterId,
      monologue: l.monologue,
      narration: l.narration,
      emotionLabel: l.emotionLabel,
      content: l.content,
      stageTag: l.stageTag,
      options: l.options,
      jumpTargetChapterId: l.jumpTargetChapterId,
      jumpNote: l.jumpNote,
      conditions: l.conditions,
      effects: l.effects
    }))
  }
  const file = {
    format: FORMAT,
    version: FORMAT_VERSION,
    exportedAt: Date.now(),
    project: {
      title: project.title,
      subtitle: project.subtitle,
      description: project.description,
      targetWords: project.targetWords,
      dailyGoal: project.dailyGoal
    },
    characters: listCharacters(projectId).map((c) => ({
      id: c.id,
      name: c.name,
      firstPerson: c.firstPerson,
      speechStyle: c.speechStyle,
      profile: c.profile,
      color: c.color,
      avatar: c.avatar
    })),
    variables: listVariables(projectId).map((v) => ({
      id: v.id,
      name: v.name,
      type: v.type,
      defaultValue: v.defaultValue,
      description: v.description
    })),
    chapters: chapters.map((c): FileChapter => ({
      id: c.id,
      parentId: c.parentId,
      kind: c.kind,
      title: c.title,
      summary: c.summary,
      notes: c.notes,
      purpose: c.purpose,
      status: c.status,
      targetWords: c.targetWords,
      storyTime: c.storyTime,
      orderIndex: c.orderIndex,
      endingType: c.endingType,
      endingName: c.endingName,
      routeName: c.routeName
    })),
    lines,
    // Term links use the file's term and character ids, which import maps to the new ones.
    terms: listTerms(projectId).map((t) => ({
      id: t.id,
      name: t.name,
      category: t.category,
      description: t.description,
      aliases: t.aliases,
      preferredForm: t.preferredForm,
      links: t.links.map((l) => ({
        relatedTermId: l.relatedTermId,
        characterId: l.characterId,
        note: l.note
      }))
    })),
    plotThreads: listThreads(projectId).map((t) => ({
      title: t.title,
      description: t.description,
      status: t.status,
      firstChapterId: t.firstChapterId,
      plannedChapterId: t.plannedChapterId,
      resolvedChapterId: t.resolvedChapterId,
      notes: t.notes,
      characterIds: t.characterIds,
      relatedChapterIds: t.links.filter((l) => l.relation === 'related').map((l) => l.chapterId)
    })),
    // Line references use the file's line ids, which import maps to the new ones.
    annotations: listAnnotations(projectId).map((a) => ({
      chapterId: a.chapterId,
      lineId: a.lineId,
      quote: a.quote,
      body: a.body,
      status: a.status,
      linkChapterId: a.linkChapterId,
      createdBy: a.createdBy,
      createdByName: a.createdByName
    })),
    outline: getOutline(projectId)?.content ?? null
  }
  return JSON.stringify(file)
}

/** Imports as a new project; every ID is regenerated so the same file can be imported twice. */
export function importProject(json: string): Project {
  return importDocument(json)
}

/** Replaces an existing project with a synced document, keeping the project row's id. */
export function importProjectInto(projectId: string, json: string): Project {
  const db = getDb()
  return db.transaction(() => {
    db.prepare('DELETE FROM projects WHERE id = ?').run(projectId)
    return importDocument(json, { projectId, preserveIds: true })
  })()
}

interface ImportOptions {
  projectId?: string
  /** Cloud documents keep their ids so every device exports the same project. */
  preserveIds?: boolean
}

function importDocument(json: string, options: ImportOptions = {}): Project {
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    throw new Error('Invalid project file: not JSON')
  }
  const root = obj(data, 'file')
  if (root.format !== FORMAT) throw new Error('Invalid project file: unknown format')
  if (!READABLE_VERSIONS.includes(root.version as number)) {
    throw new Error(`Unsupported project file version: ${String(root.version)}`)
  }

  const meta = obj(root.project, 'project')
  const projectInput = {
    title: title(meta.title, 'project.title'),
    subtitle: optStr(meta.subtitle, 'project.subtitle', 200),
    description: optStr(meta.description, 'project.description', 5000)
  }
  const goals = {
    targetWords: optNatural(meta.targetWords, 'project.targetWords') ?? null,
    dailyGoal: optNatural(meta.dailyGoal, 'project.dailyGoal') ?? null
  }
  const characters = arr(root.characters, 'characters', 5000).map((v) => ({
    id: id(obj(v, 'character').id, 'character.id'),
    input: parseCharacter(v)
  }))
  const variables =
    root.variables === undefined
      ? []
      : arr(root.variables, 'variables', 5000).map((v) => ({
          id: id(obj(v, 'variable').id, 'variable.id'),
          input: parseVariable(v)
        }))
  const fileVersion = root.version as number
  const legacy = fileVersion !== FORMAT_VERSION
  const chapters = dissolveVolumes(
    arr(root.chapters, 'chapters', 20_000).map((v, i) => parseChapter(v, i, legacy))
  )
  const linesByChapter = obj(root.lines, 'lines')
  const outline =
    root.outline === null || root.outline === undefined
      ? null
      : str(root.outline, 'outline', OUTLINE_MAX_LENGTH)
  // Files before version 7 carry no term ids; a random one still keys the mapping below.
  const terms =
    root.terms === undefined
      ? []
      : arr(root.terms, 'terms', 20_000).map((v, i) => {
          const o = obj(v, `terms[${i}]`)
          return {
            id: o.id === undefined ? randomUUID() : id(o.id, `terms[${i}].id`),
            input: parseTerm(v)
          }
        })
  const plotThreads: PlotThreadInput[] =
    root.plotThreads === undefined
      ? []
      : arr(root.plotThreads, 'plotThreads', 20_000).map(parseThread)
  const annotations =
    root.annotations === undefined
      ? []
      : arr(root.annotations, 'annotations', 20_000).map((v, i) => ({
          chapterId: id(obj(v, `annotations[${i}]`).chapterId, `annotations[${i}].chapterId`),
          input: parseAnnotation(v),
          author: parseAnnotationAuthor(v, `annotations[${i}]`)
        }))

  const chapterIds = new Set<string>()
  for (const c of chapters) {
    if (chapterIds.has(c.id)) throw new Error(`Invalid project file: duplicate chapter ${c.id}`)
    chapterIds.add(c.id)
  }
  const drafts = new Map<string, ScriptLineDraft[]>()
  for (const [chapterId, value] of Object.entries(linesByChapter)) {
    if (!chapterIds.has(chapterId)) continue
    drafts.set(
      chapterId,
      arr(value, 'lines').map((v, i) => {
        const draft = parseDraft(v, i)
        // Files before version 6 showed a speakerless dialogue line as narration.
        return fileVersion < 6 && draft.type === 'dialogue' && !draft.characterId
          ? { ...draft, narration: true }
          : draft
      })
    )
  }

  const db = getDb()
  return db.transaction(() => {
    const project = createProject(projectInput, options.projectId)
    if (goals.targetWords !== null || goals.dailyGoal !== null) updateProject(project.id, goals)

    const characterMap = new Map<string, string>()
    for (const c of characters) {
      characterMap.set(
        c.id,
        createCharacter(project.id, c.input, options.preserveIds ? c.id : undefined).id
      )
    }

    // Parents are created before children; siblings in their saved order.
    const chapterMap = new Map<string, string>()
    const insertLevel = (oldParent: string | null, newParent: string | null): void => {
      const level = chapters
        .filter((c) => c.parentId === oldParent)
        .sort((a, b) => a.orderIndex - b.orderIndex)
      for (const c of level) {
        const created = createChapter(
          {
            projectId: project.id,
            parentId: newParent,
            kind: c.kind,
            title: c.title
          },
          options.preserveIds ? c.id : undefined
        )
        const isScene = c.kind === 'scene'
        if (
          c.summary !== undefined ||
          c.notes ||
          c.purpose ||
          c.storyTime ||
          c.targetWords !== null ||
          c.status !== 'planned' ||
          (isScene && (c.endingType || c.endingName || c.routeName))
        ) {
          updateChapter(created.id, {
            summary: c.summary,
            notes: c.notes,
            purpose: c.purpose,
            storyTime: c.storyTime,
            targetWords: c.targetWords,
            status: c.status,
            ...(isScene
              ? {
                  endingType: c.endingType ?? null,
                  endingName: c.endingName ?? null,
                  routeName: c.routeName ?? null
                }
              : {})
          })
        }
        chapterMap.set(c.id, created.id)
        insertLevel(c.id, created.id)
      }
    }
    insertLevel(null, null)
    if (chapterMap.size !== chapters.length) {
      throw new Error('Invalid project file: chapter tree has missing parents')
    }

    const variableMap = new Map<string, string>()
    for (const v of variables) {
      variableMap.set(
        v.id,
        createVariable(project.id, v.input, options.preserveIds ? v.id : undefined).id
      )
    }

    // Entries are created before their links, so a link may name an entry that comes later.
    const termMap = new Map<string, string>()
    for (const t of terms) {
      termMap.set(
        t.id,
        createTerm(project.id, { ...t.input, links: [] }, options.preserveIds ? t.id : undefined).id
      )
    }
    // A link whose entry or character is missing from the file is dropped.
    for (const t of terms) {
      const links = t.input.links.flatMap((l): TermLinkInput[] => {
        const relatedTermId =
          l.relatedTermId && l.relatedTermId !== t.id ? termMap.get(l.relatedTermId) : undefined
        const characterId = l.characterId ? characterMap.get(l.characterId) : undefined
        return relatedTermId || characterId
          ? [
              {
                relatedTermId: relatedTermId ?? null,
                characterId: characterId ?? null,
                note: l.note
              }
            ]
          : []
      })
      if (links.length) setTermLinks(termMap.get(t.id)!, links)
    }

    // Only scenes can be jump targets; anything else in the file is dropped.
    const sceneIds = new Set(chapters.filter((c) => c.kind === 'scene').map((c) => c.id))
    const mapChapter = (v: string | null | undefined): string | null =>
      (v && sceneIds.has(v) && chapterMap.get(v)) || null
    const mapCharacter = (v: string | null | undefined): string | null =>
      (v && characterMap.get(v)) || null
    const keepMapped = (ids: string[], map: (v: string) => string | null): string[] =>
      ids.flatMap((x) => map(x) ?? [])
    for (const t of plotThreads) {
      createThread(project.id, {
        ...t,
        firstChapterId: mapChapter(t.firstChapterId),
        plannedChapterId: mapChapter(t.plannedChapterId),
        resolvedChapterId: mapChapter(t.resolvedChapterId),
        characterIds: keepMapped(t.characterIds, mapCharacter),
        relatedChapterIds: keepMapped(t.relatedChapterIds, mapChapter)
      })
    }

    // Rules whose variable is missing from the file are dropped.
    const mapRules = <T extends Condition | Effect>(rules: T[] | undefined): T[] | undefined => {
      const mapped = rules?.flatMap((r) => {
        const variableId = variableMap.get(r.variableId)
        return variableId ? [{ ...r, variableId }] : []
      })
      return mapped?.length ? mapped : undefined
    }
    const lineMap = new Map<string, string>()
    for (const [oldId, lines] of drafts) {
      saveLines(
        chapterMap.get(oldId)!,
        lines.map((l) => {
          const newId = options.preserveIds ? l.id : randomUUID()
          lineMap.set(l.id, newId)
          return {
            ...l,
            id: newId,
            characterId: mapCharacter(l.characterId),
            jumpTargetChapterId: mapChapter(l.jumpTargetChapterId),
            conditions: mapRules(l.conditions),
            effects: mapRules(l.effects),
            options: l.options?.map((o) => ({
              ...o,
              targetChapterId: mapChapter(o.targetChapterId),
              conditions: mapRules(o.conditions),
              effects: mapRules(o.effects)
            }))
          }
        })
      )
    }

    // A note whose scene is not in the file is dropped; one whose line is missing stays unanchored.
    for (const { chapterId: oldChapterId, input, author } of annotations) {
      const chapterId = chapterMap.get(oldChapterId)
      if (!chapterId) continue
      createAnnotation(
        project.id,
        chapterId,
        {
          ...input,
          lineId: (input.lineId && lineMap.get(input.lineId)) || null,
          linkChapterId: mapChapter(input.linkChapterId)
        },
        author
      )
    }

    if (outline) saveOutline(project.id, outline)
    return getProject(project.id)
  })()
}

/** The author a file records for a note; files written before authors were kept carry none. */
function parseAnnotationAuthor(value: unknown, field: string): AnnotationAuthor | null {
  const o = obj(value, field)
  if (o.createdBy === undefined || o.createdBy === null) return null
  const name = str(o.createdByName, `${field}.createdByName`, 50).trim()
  return name ? { id: positiveInt(o.createdBy, `${field}.createdBy`), name } : null
}

function parseChapter(value: unknown, index: number, legacy: boolean): FileChapter {
  const o = obj(value, `chapters[${index}]`)
  if (typeof o.orderIndex !== 'number' || !Number.isFinite(o.orderIndex)) {
    throw new Error(`Invalid chapters[${index}].orderIndex: expected number`)
  }
  const field = `chapters[${index}]`
  return {
    id: id(o.id, `${field}.id`),
    parentId: nullableStr(o.parentId, `${field}.parentId`, 64),
    kind: oneOf(o.kind, legacy ? [...KINDS, 'volume'] : KINDS, `${field}.kind`),
    title: title(o.title, `${field}.title`),
    summary: optStr(o.summary, `${field}.summary`, 5000),
    notes: optStr(o.notes, `${field}.notes`, 5000) ?? '',
    purpose: optStr(o.purpose, `${field}.purpose`, 5000) ?? '',
    status:
      o.status === undefined ? 'planned' : oneOf(o.status, CHAPTER_STATUSES, `${field}.status`),
    targetWords: optNatural(o.targetWords, `${field}.targetWords`) ?? null,
    storyTime: optStr(o.storyTime, `${field}.storyTime`, 200) ?? '',
    orderIndex: o.orderIndex,
    endingType:
      o.endingType === undefined || o.endingType === null
        ? null
        : oneOf(o.endingType, ENDING_TYPES, `${field}.endingType`),
    endingName: optStr(o.endingName, `${field}.endingName`, 100),
    routeName: optStr(o.routeName, `${field}.routeName`, 100)
  }
}

// Hoisted indices are spread by this so they can be sorted into their volume's place.
const ORDER_SPAN = 1_000_000

/**
 * Older files may nest chapters inside volumes, and both are chapters now. Such a volume dissolves
 * and its children take its place among its siblings, chapters carrying its name in their title.
 */
function dissolveVolumes(list: FileChapter[]): TreeChapter[] {
  const byId = new Map(list.map((c) => [c.id, c]))
  const holdsChapters = (v: FileChapter): boolean =>
    list.some((k) => k.parentId === v.id && k.kind === 'chapter')
  const volumes = list.filter((c): c is FileChapter & { kind: 'volume' } => c.kind === 'volume')
  const dissolved = new Set(volumes.filter(holdsChapters).map((v) => v.id))
  const out = list
    .filter((c): c is TreeChapter => c.kind !== 'volume')
    .map((c) => {
      const volume = c.parentId ? byId.get(c.parentId) : undefined
      return volume && dissolved.has(volume.id)
        ? {
            ...c,
            parentId: volume.parentId,
            orderIndex: volume.orderIndex * ORDER_SPAN + c.orderIndex,
            title: c.kind === 'chapter' ? `${volume.title} · ${c.title}`.slice(0, 200) : c.title
          }
        : c
    })
  for (const v of volumes) {
    if (!dissolved.has(v.id)) out.push({ ...v, kind: 'chapter' })
  }

  const siblings = new Map<string | null, TreeChapter[]>()
  for (const c of out) siblings.set(c.parentId, [...(siblings.get(c.parentId) ?? []), c])
  return [...siblings.values()].flatMap((group) => {
    const slot = (c: TreeChapter): number =>
      c.orderIndex >= ORDER_SPAN ? c.orderIndex : c.orderIndex * ORDER_SPAN
    group.sort((a, b) => slot(a) - slot(b) || (a.id < b.id ? -1 : 1))
    return group.map((c, orderIndex) => ({ ...c, orderIndex }))
  })
}
