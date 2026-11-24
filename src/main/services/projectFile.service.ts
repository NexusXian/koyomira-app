import { randomUUID } from 'crypto'
import { getDb } from '../db/client'
import type { ChapterKind, Project, ScriptLineDraft } from '../../shared/types'
import { createChapter, listChapters } from './chapter.service'
import { createCharacter, listCharacters } from './character.service'
import { listLines, saveLines } from './line.service'
import { getOutline, saveOutline } from './outline.service'
import { KINDS, OUTLINE_MAX_LENGTH, id, parseCharacter, parseDraft } from './parse'
import { createProject, getProject } from './project.service'
import { arr, nullableStr, obj, oneOf, optStr, str, title } from './validate'

export const PROJECT_FILE_EXTENSION = 'koyomira'
const FORMAT = 'koyomira-project'
const FORMAT_VERSION = 1

interface FileChapter {
  id: string
  parentId: string | null
  kind: ChapterKind
  title: string
  summary?: string
  orderIndex: number
}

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
      emotionLabel: l.emotionLabel,
      content: l.content,
      stageTag: l.stageTag,
      options: l.options,
      jumpTargetChapterId: l.jumpTargetChapterId,
      jumpNote: l.jumpNote
    }))
  }
  const file = {
    format: FORMAT,
    version: FORMAT_VERSION,
    exportedAt: Date.now(),
    project: {
      title: project.title,
      subtitle: project.subtitle,
      description: project.description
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
    chapters: chapters.map((c): FileChapter => ({
      id: c.id,
      parentId: c.parentId,
      kind: c.kind,
      title: c.title,
      summary: c.summary,
      orderIndex: c.orderIndex
    })),
    lines,
    outline: getOutline(projectId)?.content ?? null
  }
  return JSON.stringify(file)
}

/** Imports as a new project; every ID is regenerated so the same file can be imported twice. */
export function importProject(json: string): Project {
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    throw new Error('Invalid project file: not JSON')
  }
  const root = obj(data, 'file')
  if (root.format !== FORMAT) throw new Error('Invalid project file: unknown format')
  if (root.version !== FORMAT_VERSION) {
    throw new Error(`Unsupported project file version: ${String(root.version)}`)
  }

  const meta = obj(root.project, 'project')
  const projectInput = {
    title: title(meta.title, 'project.title'),
    subtitle: optStr(meta.subtitle, 'project.subtitle', 200),
    description: optStr(meta.description, 'project.description', 5000)
  }
  const characters = arr(root.characters, 'characters', 5000).map((v) => ({
    id: id(obj(v, 'character').id, 'character.id'),
    input: parseCharacter(v)
  }))
  const chapters = arr(root.chapters, 'chapters', 20_000).map(parseChapter)
  const linesByChapter = obj(root.lines, 'lines')
  const outline =
    root.outline === null || root.outline === undefined
      ? null
      : str(root.outline, 'outline', OUTLINE_MAX_LENGTH)

  const chapterIds = new Set<string>()
  for (const c of chapters) {
    if (chapterIds.has(c.id)) throw new Error(`Invalid project file: duplicate chapter ${c.id}`)
    chapterIds.add(c.id)
  }
  const drafts = new Map<string, ScriptLineDraft[]>()
  for (const [chapterId, value] of Object.entries(linesByChapter)) {
    if (!chapterIds.has(chapterId)) continue
    drafts.set(chapterId, arr(value, 'lines').map(parseDraft))
  }

  const db = getDb()
  return db.transaction(() => {
    const project = createProject(projectInput)

    const characterMap = new Map<string, string>()
    for (const c of characters) {
      characterMap.set(c.id, createCharacter(project.id, c.input).id)
    }

    // Parents are created before children; siblings in their saved order.
    const chapterMap = new Map<string, string>()
    const insertLevel = (oldParent: string | null, newParent: string | null): void => {
      const level = chapters
        .filter((c) => c.parentId === oldParent)
        .sort((a, b) => a.orderIndex - b.orderIndex)
      for (const c of level) {
        const created = createChapter({
          projectId: project.id,
          parentId: newParent,
          kind: c.kind,
          title: c.title
        })
        if (c.summary !== undefined) {
          db.prepare('UPDATE chapters SET summary = ? WHERE id = ?').run(c.summary, created.id)
        }
        chapterMap.set(c.id, created.id)
        insertLevel(c.id, created.id)
      }
    }
    insertLevel(null, null)
    if (chapterMap.size !== chapters.length) {
      throw new Error('Invalid project file: chapter tree has missing parents')
    }

    const mapChapter = (v: string | null | undefined): string | null =>
      (v && chapterMap.get(v)) || null
    const mapCharacter = (v: string | null | undefined): string | null =>
      (v && characterMap.get(v)) || null
    for (const [oldId, lines] of drafts) {
      saveLines(
        chapterMap.get(oldId)!,
        lines.map((l) => ({
          ...l,
          id: randomUUID(),
          characterId: mapCharacter(l.characterId),
          jumpTargetChapterId: mapChapter(l.jumpTargetChapterId),
          options: l.options?.map((o) => ({ ...o, targetChapterId: mapChapter(o.targetChapterId) }))
        }))
      )
    }

    if (outline) saveOutline(project.id, outline)
    return getProject(project.id)
  })()
}

function parseChapter(value: unknown, index: number): FileChapter {
  const o = obj(value, `chapters[${index}]`)
  if (typeof o.orderIndex !== 'number' || !Number.isFinite(o.orderIndex)) {
    throw new Error(`Invalid chapters[${index}].orderIndex: expected number`)
  }
  return {
    id: id(o.id, `chapters[${index}].id`),
    parentId: nullableStr(o.parentId, `chapters[${index}].parentId`, 64),
    kind: oneOf(o.kind, KINDS, `chapters[${index}].kind`),
    title: title(o.title, `chapters[${index}].title`),
    summary: optStr(o.summary, `chapters[${index}].summary`, 5000),
    orderIndex: o.orderIndex
  }
}
