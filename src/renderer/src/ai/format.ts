import type { Character, ScriptLineDraft } from '../../../shared/types'
import type { Language } from '../../../shared/settings'

export function formatSceneText(
  lines: readonly ScriptLineDraft[],
  characters: readonly Character[],
  labels: { stage: string; narration: string }
): string {
  const byId = new Map(characters.map((c) => [c.id, c]))
  return lines
    .map((line) => {
      if (line.type === 'stage') {
        const tag = line.stageTag?.trim()
        return `${tag ? `[${tag}] ` : ''}${line.content}`
      }
      if (line.type === 'dialogue') {
        if (line.characterId) {
          const name = byId.get(line.characterId)?.name ?? labels.stage
          return `${name}：${line.content}`
        }
        return `${line.narration ? labels.narration : labels.stage}：${line.content}`
      }
      if (line.type === 'choice') {
        const options = (line.options ?? []).map((option) => option.text).filter(Boolean)
        return options.length ? `[${labels.stage}] ${options.join(' / ')}` : line.content
      }
      return line.content
    })
    .filter((line) => line.trim())
    .join('\n')
}

export function formatTime(iso: string, language: Language): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString(language, {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export function formatDate(iso: string, language: Language): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(language, { year: 'numeric', month: 'numeric', day: 'numeric' })
}

export function shortTitle(text: string, max = 24): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max)}…` : clean
}
