import type { ExportDoc, ExportLabels, ExportLine, ExportOptionsLike, ExportScene } from './model'

function lineText(line: ExportLine, o: ExportOptionsLike, l: ExportLabels): string[] {
  switch (line.type) {
    case 'stage':
      return [o.includeNarrationMarker ? `【${l.stage}】${line.text}` : line.text]
    case 'dialogue':
      if (line.speaker && o.includeCharacterName) {
        return [`${line.speaker}${line.monologue ? `（${l.monologue}）` : ''}：${line.text}`]
      }
      return [
        line.narration && o.includeNarrationMarker ? `【${l.narrator}】${line.text}` : line.text
      ]
    case 'choice': {
      const out = [`${l.choice}：${line.text}`]
      if (o.includeOptions) {
        line.options?.forEach((opt, i) =>
          out.push(`  ${i + 1}. ${opt.text}${opt.target ? ` → ${opt.target}` : ''}`)
        )
      }
      return out
    }
    case 'jump':
      return [
        `【${l.jump}】→ ${line.target ?? '?'}${line.text ? `（${line.text}）` : ''}${
          line.rules?.length ? ` ${line.rules.join('，')}` : ''
        }`
      ]
    default:
      return [`【${l.set}】${(line.rules ?? []).join('；')}`]
  }
}

/** Plain text: one line per script line, scenes separated by blank lines. */
export function serializeTxt(doc: ExportDoc, o: ExportOptionsLike, l: ExportLabels): string {
  const out: string[] = [doc.title]
  if (doc.subtitle) out.push(doc.subtitle)
  const scene = (s: ExportScene): void => {
    out.push('')
    if (o.includeSceneTitle) out.push(`◆ ${s.title}`)
    if (o.includeSummary && s.summary) out.push(`（${s.summary}）`)
    for (const line of s.lines) out.push(...lineText(line, o, l))
  }
  for (const chapter of doc.chapters) {
    out.push('')
    if (o.includeChapterTitle) out.push(chapter.title)
    for (const s of chapter.scenes) scene(s)
  }
  for (const s of doc.scenes) scene(s)
  return `${out.join('\n')}\n`
}
