import type { ExportDoc, ExportLabels, ExportLine, ExportOptionsLike } from './model'

const escapeXml = (text: string): string =>
  Array.from(text)
    .filter((char) => {
      const code = char.charCodeAt(0)
      return (code >= 0x20 || char === '\n' || char === '\t') && code !== 0xfffe && code !== 0xffff
    })
    .join('')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

interface RunStyle {
  bold?: boolean
  italic?: boolean
  /** Half-points, as Word stores font sizes. */
  size?: number
}

function paragraph(text: string, style: RunStyle = {}): string {
  if (!text) return '<w:p/>'
  const props = [
    style.bold ? '<w:b/>' : '',
    style.italic ? '<w:i/>' : '',
    style.size ? `<w:sz w:val="${style.size}"/>` : ''
  ].join('')
  const runs = text
    .split('\n')
    .map((part) => `<w:t xml:space="preserve">${escapeXml(part)}</w:t>`)
    .join('<w:br/>')
  return `<w:p><w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}${runs}</w:r></w:p>`
}

function lineParagraph(line: ExportLine, o: ExportOptionsLike, l: ExportLabels): string[] {
  switch (line.type) {
    case 'stage':
      return [
        paragraph(o.includeNarrationMarker ? `【${l.stage}】${line.text}` : line.text, {
          italic: true
        })
      ]
    case 'dialogue': {
      if (line.speaker && o.includeCharacterName) {
        return [
          paragraph(`${line.speaker}${line.monologue ? `（${l.monologue}）` : ''}：${line.text}`, {
            italic: line.monologue
          })
        ]
      }
      return [
        paragraph(
          line.narration && o.includeNarrationMarker ? `【${l.narrator}】${line.text}` : line.text,
          { italic: line.narration }
        )
      ]
    }
    case 'choice': {
      const out = [paragraph(`${l.choice}：${line.text}`, { bold: true })]
      if (o.includeOptions) {
        for (const [i, option] of (line.options ?? []).entries()) {
          out.push(
            paragraph(`  ${i + 1}. ${option.text}${option.target ? ` → ${option.target}` : ''}`)
          )
        }
      }
      return out
    }
    case 'jump':
      return [
        paragraph(
          `【${l.jump}】→ ${line.target ?? '?'}${line.text ? `（${line.text}）` : ''}${
            line.rules?.length ? ` ${line.rules.join('，')}` : ''
          }`,
          { bold: true }
        )
      ]
    default:
      return [paragraph(`【${l.set}】${(line.rules ?? []).join('；')}`, { bold: true })]
  }
}

function documentXml(doc: ExportDoc, o: ExportOptionsLike, l: ExportLabels): string {
  const body: string[] = []
  body.push(paragraph(doc.title, { bold: true, size: 36 }))
  if (doc.subtitle) body.push(paragraph(doc.subtitle, { italic: true, size: 24 }))
  const scene = (s: ExportDoc['scenes'][number]): void => {
    body.push(paragraph(''))
    if (o.includeSceneTitle) body.push(paragraph(s.title, { bold: true, size: 26 }))
    if (o.includeSummary && s.summary) body.push(paragraph(s.summary, { italic: true }))
    for (const line of s.lines) body.push(...lineParagraph(line, o, l))
  }
  for (const chapter of doc.chapters) {
    body.push(paragraph(''))
    if (o.includeChapterTitle) body.push(paragraph(chapter.title, { bold: true, size: 30 }))
    for (const s of chapter.scenes) scene(s)
  }
  for (const s of doc.scenes) scene(s)
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join(
    ''
  )}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`

const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(data: Buffer): number {
  let c = 0xffffffff
  for (const byte of data) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** A stored (uncompressed) ZIP, enough for the small XML parts of a DOCX. */
function zip(entries: Array<{ name: string; data: Buffer }>): Buffer {
  const now = new Date()
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2)
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()
  const local: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8')
    const crc = crc32(entry.data)
    const header = Buffer.alloc(30)
    header.writeUInt32LE(0x04034b50, 0)
    header.writeUInt16LE(20, 4)
    header.writeUInt16LE(0x0800, 6)
    header.writeUInt16LE(0, 8)
    header.writeUInt16LE(time, 10)
    header.writeUInt16LE(date, 12)
    header.writeUInt32LE(crc, 14)
    header.writeUInt32LE(entry.data.length, 18)
    header.writeUInt32LE(entry.data.length, 22)
    header.writeUInt16LE(name.length, 26)
    header.writeUInt16LE(0, 28)
    local.push(header, name, entry.data)

    const dir = Buffer.alloc(46)
    dir.writeUInt32LE(0x02014b50, 0)
    dir.writeUInt16LE(20, 4)
    dir.writeUInt16LE(20, 6)
    dir.writeUInt16LE(0x0800, 8)
    dir.writeUInt16LE(0, 10)
    dir.writeUInt16LE(time, 12)
    dir.writeUInt16LE(date, 14)
    dir.writeUInt32LE(crc, 16)
    dir.writeUInt32LE(entry.data.length, 20)
    dir.writeUInt32LE(entry.data.length, 24)
    dir.writeUInt16LE(name.length, 28)
    dir.writeUInt16LE(0, 30)
    dir.writeUInt16LE(0, 32)
    dir.writeUInt16LE(0, 34)
    dir.writeUInt16LE(0, 36)
    dir.writeUInt32LE(0, 38)
    dir.writeUInt32LE(offset, 42)
    central.push(dir, name)
    offset += header.length + name.length + entry.data.length
  }
  const directory = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(0, 4)
  end.writeUInt16LE(0, 6)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)
  end.writeUInt16LE(0, 20)
  return Buffer.concat([...local, directory, end])
}

export function serializeDocx(doc: ExportDoc, o: ExportOptionsLike, l: ExportLabels): Buffer {
  return zip([
    { name: '[Content_Types].xml', data: Buffer.from(CONTENT_TYPES, 'utf8') },
    { name: '_rels/.rels', data: Buffer.from(RELS, 'utf8') },
    { name: 'word/document.xml', data: Buffer.from(documentXml(doc, o, l), 'utf8') }
  ])
}
