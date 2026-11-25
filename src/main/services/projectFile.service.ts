import { randomUUID } from 'crypto'
import { getDb } from '../db/client'
import type {
  ChapterKind,
  Condition,
  Effect,
  EndingType,
  Project,
  ScriptLineDraft
} from '../../shared/types'
import { createChapter, listChapters, updateChapter } from './chapter.service'
import { createCharacter, listCharacters } from './character.service'
import { listLines, saveLines } from './line.service'
import { getOutline, saveOutline } from './outline.service'
import {
  ENDING_TYPES,
  KINDS,
  OUTLINE_MAX_LENGTH,
  id,
  parseCharacter,
  parseDraft,
  parseVariable
} from './parse'
import { createProject, getProject } from './project.service'
import { arr, nullableStr, obj, oneOf, optStr, str, title } from './validate'
import { createVariable, listVariables } from './variable.service'

export const PROJECT_FILE_EXTENSION = 'koyomira'
const FORMAT = 'koyomira-project'
// Version 2 adds variables, conditions/effects and ending/route markers; version 3 replaces volumes
// with chapters. Both still import.
const FORMAT_VERSION = 3
const READABLE_VERSIONS = [1, 2, 3]

interface FileChapter {
  id: string
  parentId: string | null
  /** 'volume' only appears in files older than version 3. */
  kind: ChapterKind | 'volume'
  title: string
  summary?: string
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
      orderIndex: c.orderIndex,
      endingType: c.endingType,
      endingName: c.endingName,
      routeName: c.routeName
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
  if (!READABLE_VERSIONS.includes(root.version as number)) {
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
  const variables =
    root.variables === undefined
      ? []
      : arr(root.variables, 'variables', 5000).map((v) => ({
          id: id(obj(v, 'variable').id, 'variable.id'),
          input: parseVariable(v)
        }))
  const legacy = root.version !== FORMAT_VERSION
  const chapters = dissolveVolumes(
    arr(root.chapters, 'chapters', 20_000).map((v, i) => parseChapter(v, i, legacy))
  )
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
        if (c.summary !== undefined || c.endingType || c.endingName || c.routeName) {
          updateChapter(created.id, {
            summary: c.summary,
            ...(c.kind === 'scene'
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
      variableMap.set(v.id, createVariable(project.id, v.input).id)
    }

    // Only scenes can be jump targets; anything else in the file is dropped.
    const sceneIds = new Set(chapters.filter((c) => c.kind === 'scene').map((c) => c.id))
    const mapChapter = (v: string | null | undefined): string | null =>
      (v && sceneIds.has(v) && chapterMap.get(v)) || null
    // Rules whose variable is missing from the file are dropped.
    const mapRules = <T extends Condition | Effect>(rules: T[] | undefined): T[] | undefined => {
      const mapped = rules?.flatMap((r) => {
        const variableId = variableMap.get(r.variableId)
        return variableId ? [{ ...r, variableId }] : []
      })
      return mapped?.length ? mapped : undefined
    }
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
          conditions: mapRules(l.conditions),
          effects: mapRules(l.effects),
          options: l.options?.map((o) => ({
            ...o,
            targetChapterId: mapChapter(o.targetChapterId),
            conditions: mapRules(o.conditions),
            effects: mapRules(o.effects)
          }))
        }))
      )
    }

    if (outline) saveOutline(project.id, outline)
    return getProject(project.id)
  })()
}

function parseChapter(value: unknown, index: number, legacy: boolean): FileChapter {
  const o = obj(value, `chapters[${index}]`)
  if (typeof o.orderIndex !== 'number' || !Number.isFinite(o.orderIndex)) {
    throw new Error(`Invalid chapters[${index}].orderIndex: expected number`)
  }
  return {
    id: id(o.id, `chapters[${index}].id`),
    parentId: nullableStr(o.parentId, `chapters[${index}].parentId`, 64),
    kind: oneOf(o.kind, legacy ? [...KINDS, 'volume'] : KINDS, `chapters[${index}].kind`),
    title: title(o.title, `chapters[${index}].title`),
    summary: optStr(o.summary, `chapters[${index}].summary`, 5000),
    orderIndex: o.orderIndex,
    endingType:
      o.endingType === undefined || o.endingType === null
        ? null
        : oneOf(o.endingType, ENDING_TYPES, `chapters[${index}].endingType`),
    endingName: optStr(o.endingName, `chapters[${index}].endingName`, 100),
    routeName: optStr(o.routeName, `chapters[${index}].routeName`, 100)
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
