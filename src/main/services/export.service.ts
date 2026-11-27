import type { Chapter, ExportOptions, ID } from '../../shared/types'
import { listChapters } from './chapter.service'
import { listCharacters } from './character.service'
import { serializeHtml } from './export/html'
import { serializeJson } from './export/json'
import { serializeMarkdown } from './export/markdown'
import type { ExportDoc, ExportLabels, ExportScene } from './export/model'
import { viewLine } from './export/model'
import { serializeTxt } from './export/txt'
import { listLines } from './line.service'
import { getProject } from './project.service'
import { listVariables } from './variable.service'

export type { ExportLabels } from './export/model'

/** Reads the saved script in reading order. Callers flush the renderer's edits first. */
export function buildExportDoc(projectId: string, options: ExportOptions): ExportDoc {
  const project = getProject(projectId)
  const chapters = listChapters(projectId)
  const selected = options.chapterIds?.length ? new Set(options.chapterIds) : null
  const characters = new Map(listCharacters(projectId).map((c) => [c.id, c]))
  const variables = new Map(listVariables(projectId).map((v) => [v.id, v]))
  const titles = new Map(chapters.map((c) => [c.id, c.title]))

  const children = new Map<ID | null, Chapter[]>()
  for (const c of chapters) children.set(c.parentId, [...(children.get(c.parentId) ?? []), c])
  for (const list of children.values()) list.sort((a, b) => a.orderIndex - b.orderIndex)
  const root = children.get(null) ?? []

  const toScene = (c: Chapter): ExportScene => ({
    id: c.id,
    title: c.title,
    summary: c.summary ?? '',
    lines: listLines(c.id).map((l) => viewLine(l, characters, variables, titles))
  })
  // A selected chapter brings all of its scenes; a selected scene keeps its chapter as the container.
  const scenesOf = (c: Chapter): Chapter[] =>
    (children.get(c.id) ?? []).filter((s) => s.kind === 'scene')
  const wanted = (c: Chapter): boolean => !selected || selected.has(c.id)

  return {
    title: project.title,
    subtitle: project.subtitle ?? '',
    chapters: root
      .filter((c) => c.kind === 'chapter')
      .filter((c) => wanted(c) || scenesOf(c).some(wanted))
      .map((c) => ({
        id: c.id,
        title: c.title,
        scenes: scenesOf(c)
          .filter((s) => wanted(c) || wanted(s))
          .map(toScene)
      }))
      .filter((c) => c.scenes.length > 0),
    scenes: root.filter((s) => s.kind === 'scene' && wanted(s)).map(toScene)
  }
}

export function serializeExport(
  doc: ExportDoc,
  options: ExportOptions,
  labels: ExportLabels,
  exportedAt: number
): string {
  switch (options.format) {
    case 'txt':
      return serializeTxt(doc, options, labels)
    case 'markdown':
      return serializeMarkdown(doc, options, labels)
    case 'html':
      return serializeHtml(doc, options, labels)
    case 'json':
      return serializeJson(doc, exportedAt)
    default:
      throw new Error(`Binary export format ${options.format} is written by scriptExport`)
  }
}
