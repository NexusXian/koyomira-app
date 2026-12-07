import { useEffect, useMemo, useState } from 'react'
import type { Character, Outline, ScriptLine, ScriptLineDraft } from '../../../shared/types'
import type { TFunction } from '../stores/settings'
import { useT } from '../stores/settings'
import { useOutline } from '../stores/outline'
import { useTerms } from '../stores/terms'
import { useThreads } from '../stores/threads'
import { useWorkspace } from '../stores/workspace'
import { parentPath, scenesInOrder } from '../utils/branching'
import {
  contextId,
  type AIContextGroup,
  type AIContextReference,
  type AIProjectData
} from './types'

const trim = (text: string | undefined, max = 60): string | undefined => {
  const value = text?.replace(/\s+/g, ' ').trim()
  if (!value) return undefined
  return value.length > max ? `${value.slice(0, max)}…` : value
}

function lineContextItem(
  line: ScriptLineDraft,
  characterById: Map<string, Character>,
  t: TFunction
): AIContextReference {
  const item = (
    title: string | undefined,
    label: string,
    fallback: string
  ): AIContextReference => ({
    id: contextId('line', line.id),
    type: 'line',
    targetId: line.id,
    title: title ?? fallback,
    subtitle: label
  })

  if (line.type === 'dialogue') {
    const speaker = line.characterId ? characterById.get(line.characterId)?.name : null
    const label = speaker
      ? line.monologue
        ? `${speaker} · ${t('speaker.monologue')}`
        : speaker
      : line.narration
        ? t('speaker.narration')
        : t('line.stage')
    return item(trim(line.content, 70), label, t('line.dialogue'))
  }
  if (line.type === 'stage') {
    return item(trim(line.content, 70), line.stageTag || t('line.stage'), t('line.stage'))
  }
  if (line.type === 'choice') {
    const options = (line.options ?? [])
      .map((option) => option.text)
      .filter(Boolean)
      .join(' / ')
    return item(trim(options || line.content, 70), t('line.choice'), t('line.choice'))
  }
  if (line.type === 'jump') {
    return item(trim(line.content, 70), t('line.jump'), t('line.jump'))
  }
  return item(trim(line.content, 70), t('line.set'), t('line.set'))
}

export function useAIProjectData(): AIProjectData {
  const projectId = useWorkspace((s) => s.activeProjectId)
  const project = useWorkspace((s) => s.projects.find((p) => p.id === s.activeProjectId) ?? null)
  const characters = useWorkspace((s) => s.characters)
  const chapters = useWorkspace((s) => s.chapters)
  const variables = useWorkspace((s) => s.variables)
  const activeSceneId = useWorkspace((s) => s.activeChapterId)
  const activeLines = useWorkspace((s) => s.lines)
  const terms = useTerms((s) => s.terms)
  const termsProjectId = useTerms((s) => s.projectId)
  const threads = useThreads((s) => s.threads)
  const threadsProjectId = useThreads((s) => s.projectId)
  const [outlineState, setOutlineState] = useState<{
    projectId: string | null
    outline: Outline | null
  }>({ projectId: null, outline: null })
  const [allLinesState, setAllLinesState] = useState<{
    projectId: string | null
    lines: ScriptLine[]
  }>({ projectId: null, lines: [] })
  const outlineStatus = useOutline((s) => (s.projectId === projectId ? s.status : null))

  useEffect(() => {
    if (!projectId) return
    if (termsProjectId !== projectId) void useTerms.getState().load(projectId)
    if (threadsProjectId !== projectId) void useThreads.getState().load(projectId)
  }, [projectId, termsProjectId, threadsProjectId])

  // The chat column can stay open while the outline is edited, so the snapshot follows each save.
  useEffect(() => {
    if (!projectId || (outlineStatus && outlineStatus !== 'saved')) return
    let alive = true
    void window.api.outlines
      .get(projectId)
      .then((value) => {
        if (alive) setOutlineState({ projectId, outline: value })
      })
      .catch(() => {
        if (alive) setOutlineState({ projectId, outline: null })
      })
    return () => {
      alive = false
    }
  }, [projectId, outlineStatus])

  const scenes = useMemo(() => scenesInOrder(chapters), [chapters])
  const chapterCount = chapters.length
  // Switching scenes flushes the old one, so this snapshot names lines picked in any scene.
  useEffect(() => {
    if (!projectId) return
    let alive = true
    void window.api.lines
      .listProject(projectId)
      .then((lines) => {
        if (alive) setAllLinesState({ projectId, lines })
      })
      .catch(() => {
        if (alive) setAllLinesState({ projectId: null, lines: [] })
      })
    return () => {
      alive = false
    }
  }, [projectId, activeSceneId, chapterCount])
  const ready =
    Boolean(projectId) &&
    termsProjectId === projectId &&
    threadsProjectId === projectId &&
    outlineState.projectId === projectId &&
    allLinesState.projectId === projectId

  return {
    project,
    characters,
    chapters,
    scenes,
    terms: termsProjectId === projectId ? terms : [],
    threads: threadsProjectId === projectId ? threads : [],
    variables,
    outline: outlineState.projectId === projectId ? outlineState.outline : null,
    activeSceneId,
    activeLines,
    allLines: allLinesState.projectId === projectId ? allLinesState.lines : [],
    ready
  }
}

export function useAIContextGroups(data: AIProjectData): AIContextGroup[] {
  const t = useT()
  return useMemo(() => buildContextGroups(data, t), [data, t])
}

/** References for selected line ids, including lines of scenes that are not open. */
export function useAIContextLineRefs(data: AIProjectData): Map<string, AIContextReference> {
  const t = useT()
  const { allLines, activeSceneId, characters } = data
  return useMemo(() => {
    const characterById = new Map(characters.map((character) => [character.id, character]))
    const index = new Map<string, AIContextReference>()
    for (const line of allLines) {
      // The open scene resolves from the editor, where unsaved edits are visible.
      if (line.chapterId === activeSceneId) continue
      const ref = lineContextItem(line, characterById, t)
      index.set(ref.id, ref)
    }
    return index
  }, [allLines, activeSceneId, characters, t])
}

/** Ids of every saved line, so a scene switch does not drop line contexts picked elsewhere. */
export function useAIProjectLineIds(data: AIProjectData): ReadonlySet<string> {
  const { allLines } = data
  return useMemo(() => new Set(allLines.map((line) => contextId('line', line.id))), [allLines])
}

export function buildContextGroups(data: AIProjectData, t: TFunction): AIContextGroup[] {
  const chapterById = new Map(data.chapters.map((c) => [c.id, c]))
  const characterById = new Map(data.characters.map((character) => [character.id, character]))
  const groups: AIContextGroup[] = []

  groups.push({
    type: 'project',
    label: t('ai.context.project'),
    items: data.project
      ? [
          {
            id: contextId('project', data.project.id),
            type: 'project',
            targetId: data.project.id,
            title: data.project.title,
            subtitle: trim(data.project.description, 80)
          }
        ]
      : []
  })

  groups.push({
    type: 'character',
    label: t('ai.context.characters'),
    items: data.characters.map((character) => ({
      id: contextId('character', character.id),
      type: 'character',
      targetId: character.id,
      title: character.name,
      subtitle: trim(character.speechStyle || character.profile, 50)
    }))
  })

  groups.push({
    type: 'chapter',
    label: t('ai.context.chapters'),
    items: data.chapters
      .filter((chapter) => chapter.kind === 'chapter')
      .map((chapter) => ({
        id: contextId('chapter', chapter.id),
        type: 'chapter',
        targetId: chapter.id,
        title: chapter.title,
        subtitle: trim(chapter.summary, 60)
      }))
  })

  groups.push({
    type: 'scene',
    label: t('ai.context.scenes'),
    items: data.scenes.map((scene) => ({
      id: contextId('scene', scene.id),
      type: 'scene',
      targetId: scene.id,
      title: scene.title,
      subtitle: trim(
        [parentPath(scene, chapterById), scene.summary || scene.notes].filter(Boolean).join(' · '),
        70
      )
    }))
  })

  if (data.scenes.some((scene) => scene.id === data.activeSceneId)) {
    groups.push({
      type: 'line',
      label: t('ai.context.lines'),
      items: data.activeLines.map((line) => lineContextItem(line, characterById, t))
    })
  }

  groups.push({
    type: 'outline',
    label: t('ai.context.outline'),
    items:
      data.outline && data.outline.content.trim()
        ? [
            {
              id: contextId('outline', data.outline.id),
              type: 'outline',
              targetId: data.outline.id,
              title: t('ai.context.outline'),
              subtitle: trim(data.outline.content, 70)
            }
          ]
        : []
  })

  groups.push({
    type: 'timeline',
    label: t('ai.context.timeline'),
    items: data.scenes
      .filter((scene) => scene.storyTime.trim())
      .map((scene) => ({
        id: contextId('timeline', scene.id),
        type: 'timeline',
        targetId: scene.id,
        title: `${scene.storyTime} · ${scene.title}`,
        subtitle: trim(scene.summary, 50)
      }))
  })

  groups.push({
    type: 'foreshadowing',
    label: t('ai.context.foreshadowing'),
    items: data.threads.map((thread) => ({
      id: contextId('foreshadowing', thread.id),
      type: 'foreshadowing',
      targetId: thread.id,
      title: thread.title,
      subtitle: trim(`${t(`thread.status.${thread.status}`)} · ${thread.description}`, 60)
    }))
  })

  groups.push({
    type: 'glossary',
    label: t('ai.context.glossary'),
    items: data.terms.map((term) => ({
      id: contextId('glossary', term.id),
      type: 'glossary',
      targetId: term.id,
      title: term.name,
      subtitle: trim(term.description, 60)
    }))
  })

  groups.push({
    type: 'variable',
    label: t('ai.context.variables'),
    items: data.variables.map((variable) => ({
      id: contextId('variable', variable.id),
      type: 'variable',
      targetId: variable.id,
      title: variable.name,
      subtitle: trim(
        `${variable.type} = ${String(variable.defaultValue)}${
          variable.description ? ` · ${variable.description}` : ''
        }`,
        60
      )
    }))
  })

  return groups
}

export function resolveContextRefs(
  ids: readonly string[],
  groups: readonly AIContextGroup[],
  lineRefs?: ReadonlyMap<string, AIContextReference>
): AIContextReference[] {
  const byId = new Map(groups.flatMap((group) => group.items.map((item) => [item.id, item])))
  return ids
    .map((id) => byId.get(id) ?? lineRefs?.get(id))
    .filter((item): item is AIContextReference => Boolean(item))
}
