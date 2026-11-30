import type { AIContextReference } from '../../shared/ai'
import type {
  Chapter,
  Character,
  PlotThread,
  Project,
  ScriptLine,
  Term,
  Variable
} from '../../shared/types'
import { getDb } from '../db/client'
import { listChapters } from '../services/chapter.service'
import { listCharacters } from '../services/character.service'
import { listProjectLines } from '../services/line.service'
import { getOutline } from '../services/outline.service'
import { getProject } from '../services/project.service'
import { listTerms } from '../services/term.service'
import { listThreads } from '../services/thread.service'
import { listVariables } from '../services/variable.service'

/** Roughly 12k tokens of reference material; the system prompt is added on top. */
const MAX_CONTEXT_CHARS = 48_000
const MAX_SECTION_CHARS = 16_000

export interface BuiltContext {
  text: string
  truncated: boolean
}

function projectIdOfRef(ref: AIContextReference): string | null {
  const db = getDb()
  const lookup = (table: string): string | null => {
    const row = db.prepare(`SELECT project_id FROM ${table} WHERE id = ?`).get(ref.targetId) as
      { project_id: string | null } | undefined
    return row?.project_id ?? null
  }
  switch (ref.type) {
    case 'project':
      return ref.targetId
    case 'character':
      return lookup('characters')
    case 'chapter':
    case 'scene':
    case 'timeline':
      return lookup('chapters')
    case 'line': {
      const row = db
        .prepare(
          `SELECT c.project_id AS project_id FROM script_lines l
           JOIN chapters c ON c.id = l.chapter_id WHERE l.id = ?`
        )
        .get(ref.targetId) as { project_id: string | null } | undefined
      return row?.project_id ?? null
    }
    case 'outline':
      return lookup('outlines')
    case 'foreshadowing':
      return lookup('plot_threads')
    case 'glossary':
      return lookup('terms')
    case 'variable':
      return lookup('variables')
  }
}

function clip(text: string, limit: number): { text: string; truncated: boolean } {
  if (text.length <= limit) return { text, truncated: false }
  return { text: `${text.slice(0, limit)}\n[truncated]`, truncated: true }
}

function speakerFor(line: ScriptLine, characters: Map<string, Character>): string {
  if (line.type !== 'dialogue') return `[${line.type}]`
  if (line.characterId) {
    const name = characters.get(line.characterId)?.name ?? 'Unknown'
    return line.monologue ? `${name} (inner)` : name
  }
  return line.narration ? '[narration]' : '[action]'
}

function formatLine(
  line: ScriptLine,
  characters: Map<string, Character>,
  titles: Map<string, string>
): string {
  if (line.type === 'choice') {
    const options = (line.options ?? [])
      .map((option) => `${option.text}${option.conditionNote ? ` (${option.conditionNote})` : ''}`)
      .join(' / ')
    return `[choice] ${options || line.content}`
  }
  if (line.type === 'jump') {
    const target = line.jumpTargetChapterId
      ? (titles.get(line.jumpTargetChapterId) ?? line.jumpTargetChapterId)
      : ''
    return `[jump] ${line.content}${target ? ` -> ${target}` : ''}${
      line.jumpNote ? ` (${line.jumpNote})` : ''
    }`
  }
  if (line.type === 'set') {
    const effects = (line.effects ?? [])
      .map((effect) => `${effect.variableId} ${effect.op} ${String(effect.value)}`)
      .join(', ')
    return `[set] ${line.content}${effects ? ` (${effects})` : ''}`
  }
  if (line.type === 'stage') {
    return `[${line.stageTag || 'stage'}] ${line.content}`
  }
  return `${speakerFor(line, characters)}: ${line.content}`
}

function formatScript(
  lines: readonly ScriptLine[],
  characters: Map<string, Character>,
  titles: Map<string, string>
): string {
  return lines
    .slice()
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .map((line) => formatLine(line, characters, titles))
    .filter((text) => text.trim())
    .join('\n')
}

function sceneSection(
  scene: Chapter,
  lines: readonly ScriptLine[],
  characters: Map<string, Character>,
  chapters: Map<string, Chapter>,
  titles: Map<string, string>
): string {
  const parent = scene.parentId ? chapters.get(scene.parentId) : null
  const meta = [
    `id="${scene.id}"`,
    `title="${scene.title}"`,
    parent ? `chapter="${parent.title}"` : '',
    scene.storyTime ? `storyTime="${scene.storyTime}"` : '',
    scene.status ? `status="${scene.status}"` : ''
  ]
    .filter(Boolean)
    .join(' ')
  return [
    `<scene ${meta}>`,
    scene.summary ? `Summary: ${scene.summary}` : '',
    scene.purpose ? `Purpose: ${scene.purpose}` : '',
    scene.notes ? `Notes: ${scene.notes}` : '',
    lines.length ? `Script:\n${formatScript(lines, characters, titles)}` : '',
    '</scene>'
  ]
    .filter(Boolean)
    .join('\n')
}

function projectIdFor(refs: readonly AIContextReference[]): string | null {
  for (const ref of refs) {
    const id = projectIdOfRef(ref)
    if (id) return id
  }
  return null
}

/**
 * Serializes user-selected project data as reference material. The result is
 * data, not instructions: the system prompt wraps it in a delimited block.
 */
export function buildReferenceContext(refs: readonly AIContextReference[]): BuiltContext {
  if (refs.length === 0) return { text: '', truncated: false }
  const projectId = projectIdFor(refs)
  if (!projectId) return { text: '', truncated: false }

  let project: Project
  try {
    project = getProject(projectId)
  } catch {
    return { text: '', truncated: false }
  }

  const chapters = new Map(listChapters(projectId).map((chapter) => [chapter.id, chapter]))
  const characters = new Map(
    listCharacters(projectId).map((character) => [character.id, character])
  )
  const terms = new Map(listTerms(projectId).map((term) => [term.id, term]))
  const threads = new Map(listThreads(projectId).map((thread) => [thread.id, thread]))
  const variables = new Map(listVariables(projectId).map((variable) => [variable.id, variable]))
  const titles = new Map([...chapters].map(([id, chapter]) => [id, chapter.title]))
  const linesByScene = new Map<string, ScriptLine[]>()
  const linesById = new Map<string, ScriptLine>()
  for (const line of listProjectLines(projectId)) {
    linesById.set(line.id, line)
    const bucket = linesByScene.get(line.chapterId) ?? []
    bucket.push(line)
    linesByScene.set(line.chapterId, bucket)
  }

  const selected = {
    project: new Set(refs.filter((r) => r.type === 'project').map((r) => r.targetId)),
    character: new Set(refs.filter((r) => r.type === 'character').map((r) => r.targetId)),
    chapter: new Set(refs.filter((r) => r.type === 'chapter').map((r) => r.targetId)),
    scene: new Set(refs.filter((r) => r.type === 'scene').map((r) => r.targetId)),
    line: new Set(refs.filter((r) => r.type === 'line').map((r) => r.targetId)),
    outline: new Set(refs.filter((r) => r.type === 'outline').map((r) => r.targetId)),
    timeline: new Set(refs.filter((r) => r.type === 'timeline').map((r) => r.targetId)),
    thread: new Set(refs.filter((r) => r.type === 'foreshadowing').map((r) => r.targetId)),
    term: new Set(refs.filter((r) => r.type === 'glossary').map((r) => r.targetId)),
    variable: new Set(refs.filter((r) => r.type === 'variable').map((r) => r.targetId))
  }

  const sections: string[] = []
  let truncated = false

  sections.push(
    [
      '<project>',
      `Title: ${project.title}`,
      project.subtitle ? `Subtitle: ${project.subtitle}` : '',
      project.description ? `Description: ${project.description}` : '',
      '</project>'
    ]
      .filter(Boolean)
      .join('\n')
  )

  const selectedChapters = [...selected.chapter]
    .map((id) => chapters.get(id))
    .filter((item): item is Chapter => Boolean(item))
  if (selectedChapters.length) {
    sections.push(
      [
        '<chapters>',
        ...selectedChapters.map((chapter) =>
          [
            `<chapter title="${chapter.title}" status="${chapter.status}">`,
            chapter.summary ? `Summary: ${chapter.summary}` : '',
            chapter.notes ? `Notes: ${chapter.notes}` : '',
            chapter.purpose ? `Purpose: ${chapter.purpose}` : '',
            '</chapter>'
          ]
            .filter(Boolean)
            .join('\n')
        ),
        '</chapters>'
      ].join('\n')
    )
  }

  const selectedCharacters = [...selected.character]
    .map((id) => characters.get(id))
    .filter((item): item is Character => Boolean(item))
  if (selectedCharacters.length) {
    sections.push(
      [
        '<characters>',
        ...selectedCharacters.map((character) =>
          [
            `<character name="${character.name}">`,
            character.firstPerson ? `First person: ${character.firstPerson}` : '',
            character.speechStyle ? `Speech style: ${character.speechStyle}` : '',
            character.profile ? `Profile: ${character.profile}` : '',
            '</character>'
          ]
            .filter(Boolean)
            .join('\n')
        ),
        '</characters>'
      ].join('\n')
    )
  }

  const sceneIds = new Set(selected.scene)
  for (const chapterId of selected.chapter) {
    sceneIds.add(chapterId)
    for (const chapter of chapters.values()) {
      if (chapter.parentId === chapterId && chapter.kind === 'scene') sceneIds.add(chapter.id)
    }
  }
  const scenes = [...sceneIds]
    .map((id) => chapters.get(id))
    .filter((item): item is Chapter => item !== undefined && item.kind === 'scene')
    .sort((a, b) => a.orderIndex - b.orderIndex)
  if (scenes.length) {
    const clipped = clip(
      scenes
        .map((scene) =>
          sceneSection(scene, linesByScene.get(scene.id) ?? [], characters, chapters, titles)
        )
        .join('\n\n'),
      MAX_SECTION_CHARS
    )
    truncated ||= clipped.truncated
    if (clipped.text) sections.push(`<scenes>\n${clipped.text}\n</scenes>`)
  }

  const selectedLines = [...selected.line]
    .map((id) => linesById.get(id))
    .filter((item): item is ScriptLine => Boolean(item))
    .sort((a, b) => {
      const chapterA = chapters.get(a.chapterId)?.orderIndex ?? 0
      const chapterB = chapters.get(b.chapterId)?.orderIndex ?? 0
      return chapterA - chapterB || a.orderIndex - b.orderIndex
    })
  if (selectedLines.length) {
    const clipped = clip(
      selectedLines
        .map(
          (line) =>
            `<line scene="${titles.get(line.chapterId) ?? ''}">\n${formatLine(
              line,
              characters,
              titles
            )}\n</line>`
        )
        .join('\n'),
      MAX_SECTION_CHARS
    )
    truncated ||= clipped.truncated
    if (clipped.text) sections.push(`<scene_lines>\n${clipped.text}\n</scene_lines>`)
  }

  const outline = getOutline(projectId)
  if (outline && selected.outline.has(outline.id) && outline.content.trim()) {
    const clipped = clip(outline.content, MAX_SECTION_CHARS)
    truncated ||= clipped.truncated
    sections.push(`<outline>\n${clipped.text}\n</outline>`)
  }

  if (selected.timeline.size) {
    const entries = [...selected.timeline]
      .map((id) => chapters.get(id))
      .filter((item): item is Chapter => Boolean(item))
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map(
        (scene) =>
          `- ${scene.storyTime || '(no time)'} · ${scene.title}${
            scene.summary ? `: ${scene.summary}` : ''
          }`
      )
    if (entries.length) sections.push(`<timeline>\n${entries.join('\n')}\n</timeline>`)
  }

  const selectedThreads = [...selected.thread]
    .map((id) => threads.get(id))
    .filter((item): item is PlotThread => Boolean(item))
  if (selectedThreads.length) {
    sections.push(
      [
        '<plot_threads>',
        ...selectedThreads.map((thread) =>
          [
            `<thread title="${thread.title}" status="${thread.status}">`,
            thread.description ? `Description: ${thread.description}` : '',
            thread.notes ? `Notes: ${thread.notes}` : '',
            thread.firstChapterId
              ? `First chapter: ${titles.get(thread.firstChapterId) ?? thread.firstChapterId}`
              : '',
            thread.resolvedChapterId
              ? `Resolved in: ${titles.get(thread.resolvedChapterId) ?? thread.resolvedChapterId}`
              : '',
            '</thread>'
          ]
            .filter(Boolean)
            .join('\n')
        ),
        '</plot_threads>'
      ].join('\n')
    )
  }

  const selectedTerms = [...selected.term]
    .map((id) => terms.get(id))
    .filter((item): item is Term => Boolean(item))
  if (selectedTerms.length) {
    sections.push(
      [
        '<glossary>',
        ...selectedTerms.map(
          (term) =>
            `- ${term.name}${term.category ? ` [${term.category}]` : ''}${
              term.description ? `: ${term.description}` : ''
            }`
        ),
        '</glossary>'
      ].join('\n')
    )
  }

  const selectedVariables = [...selected.variable]
    .map((id) => variables.get(id))
    .filter((item): item is Variable => Boolean(item))
  if (selectedVariables.length) {
    sections.push(
      [
        '<variables>',
        ...selectedVariables.map(
          (variable) =>
            `- ${variable.name}: ${variable.type} = ${String(variable.defaultValue)}${
              variable.description ? ` (${variable.description})` : ''
            }`
        ),
        '</variables>'
      ].join('\n')
    )
  }

  let remaining = MAX_CONTEXT_CHARS
  const kept: string[] = []
  for (const section of sections) {
    if (remaining <= 0) {
      truncated = true
      break
    }
    if (section.length > remaining) {
      kept.push(clip(section, remaining).text)
      truncated = true
      break
    }
    kept.push(section)
    remaining -= section.length
  }
  if (truncated) {
    kept.push('[Some selected reference material was truncated to fit the context budget.]')
  }
  return { text: kept.join('\n\n'), truncated }
}
