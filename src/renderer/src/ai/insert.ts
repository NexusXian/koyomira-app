import type { Character, ID, ScriptLineDraft } from '../../../shared/types'
import { useWorkspace } from '../stores/workspace'

const STAGE_LABELS = ['演出', 'Stage', '舞台', 'ト書き', 'Ремарка']
const NARRATION_LABELS = ['旁白', 'Narration', 'ナレーション', 'Повествование']

export interface InsertOptions {
  characters: readonly Character[]
  /** Speaker for generated dialogue that has no explicit name. */
  characterId?: ID | null
  stageLabels?: readonly string[]
  narrationLabels?: readonly string[]
}

const normalize = (text: string): string => text.replace(/\u3000/g, ' ').trim()

const unquote = (text: string): string => {
  const match = /^[“"「『]([\s\S]*)[”"」』]$/.exec(text)
  if (!match || /[“"「『”"」』]/.test(match[1])) return text
  return match[1].trim()
}

const makeId = (): string => crypto.randomUUID()

/** Turns generated prose into typed lines, matching speakers against character cards. */
export function parseGeneratedText(text: string, options: InsertOptions): ScriptLineDraft[] {
  const byName = new Map<string, ID>()
  for (const character of options.characters) {
    const name = normalize(character.name)
    if (name) byName.set(name, character.id)
  }
  const stageLabels = new Set(
    [...STAGE_LABELS, ...(options.stageLabels ?? [])].map(normalize).filter(Boolean)
  )
  const narrationLabels = new Set(
    [...NARRATION_LABELS, ...(options.narrationLabels ?? [])].map(normalize).filter(Boolean)
  )
  const fallbackId = options.characterId ?? null
  const lines: ScriptLineDraft[] = []
  const rawLines = text.split(/\r?\n/).map(normalize).filter(Boolean)
  const hasExplicitSpeaker = rawLines.some((line) => {
    const match = /^([^：:]{1,24})[：:]/.exec(line)
    if (!match) return false
    const name = normalize(match[1])
    return narrationLabels.has(name) || stageLabels.has(name) || byName.has(name)
  })
  let usedFallback = false

  for (const line of rawLines) {
    const tagged = /^\[([^\]]{1,24})\]\s*(.+)$/.exec(line)
    if (tagged) {
      lines.push({
        id: makeId(),
        type: 'stage',
        stageTag: normalize(tagged[1]),
        content: normalize(tagged[2])
      })
      continue
    }

    const speaker = /^([^：:]{1,24})[：:]\s*(.*)$/.exec(line)
    if (speaker) {
      const name = normalize(speaker[1])
      const content = normalize(speaker[2])
      if (narrationLabels.has(name)) {
        if (content) {
          lines.push({
            id: makeId(),
            type: 'dialogue',
            characterId: null,
            narration: true,
            content
          })
        }
        continue
      }
      if (stageLabels.has(name)) {
        if (content) lines.push({ id: makeId(), type: 'stage', content })
        continue
      }
      const characterId = byName.get(name)
      if (characterId) {
        if (content) {
          lines.push({ id: makeId(), type: 'dialogue', characterId, content: unquote(content) })
        }
        continue
      }
      // An unknown prefix is prose rather than a speaker name.
      lines.push({ id: makeId(), type: 'stage', content: line })
      continue
    }

    if (fallbackId && !hasExplicitSpeaker && !usedFallback) {
      usedFallback = true
      const emotion = /^[（(]([^）)]{1,20})[）)]\s*(.+)$/.exec(line)
      lines.push({
        id: makeId(),
        type: 'dialogue',
        characterId: fallbackId,
        content: unquote(emotion ? normalize(emotion[2]) : line),
        emotionLabel: emotion ? normalize(emotion[1]) : null
      })
    } else {
      lines.push({ id: makeId(), type: 'stage', content: line })
    }
  }

  return lines
}

/** Appends generated lines to the end of the open scene. */
export function insertGeneratedText(text: string, options: InsertOptions): boolean {
  const inserted = parseGeneratedText(text, options)
  if (inserted.length === 0) return false

  const workspace = useWorkspace.getState()
  if (!workspace.activeChapterId) return false

  workspace.setLines([...workspace.lines, ...inserted], {
    action: 'insert',
    lineId: inserted[0]?.id
  })
  workspace.requestFocusLine(inserted[0]?.id ?? null)
  return true
}

/** Replaces the selected lines with generated lines, keeping the first target's position. */
export function replaceGeneratedText(
  text: string,
  lineIds: readonly ID[],
  options: InsertOptions
): boolean {
  const inserted = parseGeneratedText(text, options)
  if (inserted.length === 0 || lineIds.length === 0) return false

  const workspace = useWorkspace.getState()
  if (!workspace.activeChapterId) return false

  const targets = new Set(lineIds)
  const firstIndex = workspace.lines.findIndex((line) => targets.has(line.id))
  if (firstIndex < 0) return false

  const kept = workspace.lines.filter((line) => !targets.has(line.id))
  const insertAt = workspace.lines
    .slice(0, firstIndex)
    .filter((line) => !targets.has(line.id)).length
  kept.splice(insertAt, 0, ...inserted)

  workspace.setLines(kept, { action: 'replace', lineId: inserted[0]?.id })
  workspace.requestFocusLine(inserted[0]?.id ?? null)
  return true
}
