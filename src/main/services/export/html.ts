import type { ExportDoc, ExportLabels, ExportLine, ExportOptionsLike, ExportScene } from './model'

export const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

const p = (cls: string, text: string): string => `<p class="${cls}">${escapeHtml(text)}</p>`

function lineHtml(line: ExportLine, o: ExportOptionsLike, l: ExportLabels): string[] {
  switch (line.type) {
    case 'stage':
      return [p('stage', line.text)]
    case 'dialogue': {
      if (line.speaker && o.includeCharacterName) {
        const tag = line.monologue
          ? `<span class="monologue">${escapeHtml(l.monologue)}</span>`
          : ''
        return [
          `<p class="dialogue${line.monologue ? ' monologue' : ''}"><span class="speaker">${escapeHtml(line.speaker)}</span>${tag}${escapeHtml(line.text)}</p>`
        ]
      }
      return [p(!line.speaker && o.includeNarrationMarker ? 'narration' : 'dialogue', line.text)]
    }
    case 'choice': {
      const out = [p('question', line.text || l.choice)]
      if (o.includeOptions) {
        const items = (line.options ?? [])
          .map(
            (opt) =>
              `<li>${escapeHtml(opt.text)}${
                opt.target ? `<span class="target"> → ${escapeHtml(opt.target)}</span>` : ''
              }</li>`
          )
          .join('')
        if (items) out.push(`<ol>${items}</ol>`)
      }
      return out
    }
    case 'jump':
      return [
        p(
          'jump',
          `→ ${line.target ?? '?'}${line.text ? `（${line.text}）` : ''}${
            line.rules?.length ? ` ${line.rules.join('，')}` : ''
          }`
        )
      ]
    default:
      return (line.rules ?? []).map((r) => p('set', r))
  }
}

const CSS = `body{max-width:760px;margin:40px auto;padding:0 20px;font-family:-apple-system,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;line-height:1.8;color:#1f2329}
h1{font-size:28px}h2{font-size:22px;margin-top:2em;border-bottom:1px solid #ddd;padding-bottom:4px}h3{font-size:17px;margin-top:1.6em}
.summary{color:#666;font-style:italic}.stage{color:#555;font-style:italic}.narration{color:#555}
.dialogue{margin:.4em 0}.speaker{font-weight:700;margin-right:.5em}.speaker::after{content:"："}.monologue{color:#777;font-style:italic}
.dialogue.monologue{font-style:italic}.question{font-weight:600;margin-top:1em}.target{color:#777}ol{margin:.2em 0 .6em;padding-left:1.6em}
.jump,.set{color:#777;font-size:.95em}`

/** A standalone page that opens in any browser. */
export function serializeHtml(doc: ExportDoc, o: ExportOptionsLike, l: ExportLabels): string {
  const out: string[] = [
    '<!doctype html>',
    `<html lang="${escapeHtml(l.language)}">`,
    '<head>',
    '<meta charset="utf-8">',
    `<meta name="viewport" content="width=device-width, initial-scale=1">`,
    `<title>${escapeHtml(doc.title)}</title>`,
    `<style>${CSS}</style>`,
    '</head>',
    '<body>',
    `<h1>${escapeHtml(doc.title)}</h1>`
  ]
  if (doc.subtitle) out.push(`<p class="subtitle">${escapeHtml(doc.subtitle)}</p>`)
  const scene = (s: ExportScene, level: number): void => {
    out.push('<section class="scene">')
    if (o.includeSceneTitle) out.push(`<h${level}>${escapeHtml(s.title)}</h${level}>`)
    if (o.includeSummary && s.summary) out.push(p('summary', s.summary))
    for (const line of s.lines) out.push(...lineHtml(line, o, l))
    out.push('</section>')
  }
  for (const chapter of doc.chapters) {
    out.push('<section class="chapter">')
    if (o.includeChapterTitle) out.push(`<h2>${escapeHtml(chapter.title)}</h2>`)
    for (const s of chapter.scenes) scene(s, 3)
    out.push('</section>')
  }
  for (const s of doc.scenes) scene(s, 2)
  out.push('</body>', '</html>', '')
  return out.join('\n')
}
