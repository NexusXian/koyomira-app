import type { ExportDoc, ExportLabels, ExportLine, ExportOptionsLike, ExportScene } from './model'

const esc = (s: string): string => s.replace(/[\\`*_~[\]<>]/g, '\\$&')

function lineMd(line: ExportLine, o: ExportOptionsLike, l: ExportLabels): string[] {
  const text = esc(line.text)
  switch (line.type) {
    case 'stage':
      return [`*${text}*`]
    case 'dialogue': {
      if (line.speaker && o.includeCharacterName) {
        const tag = line.monologue ? `（${esc(l.monologue)}）` : ''
        return [`**${esc(line.speaker)}**${tag}：${line.monologue ? `*${text}*` : text}`]
      }
      return [line.narration && o.includeNarrationMarker ? `*${text}*` : text]
    }
    case 'choice': {
      const out = [`**${line.text ? text : esc(l.choice)}**`]
      line.options?.forEach((opt, i) => {
        if (o.includeOptions) {
          out.push(`${i + 1}. ${esc(opt.text)}${opt.target ? ` → ${esc(opt.target)}` : ''}`)
        }
      })
      return out
    }
    case 'jump':
      return [
        `→ ${esc(line.target ?? '?')}${line.text ? `（${text}）` : ''}${
          line.rules?.length ? ` — ${esc(line.rules.join('，'))}` : ''
        }`
      ]
    default:
      return (line.rules ?? []).map((r) => `- ${esc(r)}`)
  }
}

/** Every script line is its own paragraph so the text reads the same as in the editor. */
export function serializeMarkdown(doc: ExportDoc, o: ExportOptionsLike, l: ExportLabels): string {
  const out: string[] = [`# ${esc(doc.title)}`]
  if (doc.subtitle) out.push(`*${esc(doc.subtitle)}*`)
  const scene = (s: ExportScene, level: number): void => {
    out.push('')
    if (o.includeSceneTitle) out.push(`${'#'.repeat(level)} ${esc(s.title)}`, '')
    if (o.includeSummary && s.summary) out.push(`> ${esc(s.summary)}`, '')
    let first = true
    for (const line of s.lines) {
      // The first row is a paragraph; rows that follow (list items) stay attached to it.
      const [head, ...rest] = lineMd(line, o, l)
      if (!first) out.push('')
      out.push(head, ...rest)
      first = false
    }
  }
  for (const chapter of doc.chapters) {
    out.push('')
    if (o.includeChapterTitle) out.push(`## ${esc(chapter.title)}`)
    for (const s of chapter.scenes) scene(s, 3)
  }
  for (const s of doc.scenes) scene(s, 2)
  return `${out.join('\n')}\n`
}
