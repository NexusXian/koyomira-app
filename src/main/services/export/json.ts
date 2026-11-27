import type { ExportDoc, ExportLine } from './model'

interface SceneJson {
  id: string
  title: string
  summary?: string
  lines: Array<Record<string, unknown>>
}

/** Every field is kept, whatever the presentation options, so other tools can use it. */
export function serializeJson(doc: ExportDoc, exportedAt: number): string {
  const line = ({
    type,
    text,
    speaker,
    monologue,
    narration,
    emotion,
    options,
    target,
    rules
  }: ExportLine): Record<string, unknown> => {
    const out: Record<string, unknown> = { type, text }
    if (speaker !== undefined) out.speaker = speaker
    if (monologue) out.monologue = true
    if (narration) out.narration = true
    if (emotion) out.emotion = emotion
    if (options?.length) out.options = options
    if (target !== undefined) out.target = target
    if (rules?.length) out.rules = rules
    return out
  }
  const scene = (s: ExportDoc['scenes'][number]): SceneJson => ({
    id: s.id,
    title: s.title,
    summary: s.summary || undefined,
    lines: s.lines.map(line)
  })
  const file = {
    format: 'koyomira-script',
    version: 1,
    exportedAt,
    project: { title: doc.title, subtitle: doc.subtitle || undefined },
    chapters: doc.chapters.map((c) => ({ id: c.id, title: c.title, scenes: c.scenes.map(scene) })),
    scenes: doc.scenes.map(scene)
  }
  return `${JSON.stringify(file, null, 2)}\n`
}
