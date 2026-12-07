export interface DiffLine {
  kind: 'same' | 'add' | 'remove'
  text: string
}

export type DiffCellKind = DiffLine['kind'] | 'empty'

export interface DiffCell {
  kind: DiffCellKind
  text: string
  /** 1-based line number; null for a blank cell that keeps both sides aligned. */
  number: number | null
}

export interface DiffRow {
  left: DiffCell
  right: DiffCell
}

/** Line-level Longest Common Subsequence diff for previews. */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.replace(/\r\n/g, '\n').split('\n')
  const b = after.replace(/\r\n/g, '\n').split('\n')
  const rows = a.length + 1
  const cols = b.length + 1
  const table: number[][] = Array.from({ length: rows }, () => Array<number>(cols).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i][j] =
        a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1])
    }
  }
  const out: DiffLine[] = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ kind: 'same', text: a[i] })
      i++
      j++
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      out.push({ kind: 'remove', text: a[i] })
      i++
    } else {
      out.push({ kind: 'add', text: b[j] })
      j++
    }
  }
  while (i < a.length) out.push({ kind: 'remove', text: a[i++] })
  while (j < b.length) out.push({ kind: 'add', text: b[j++] })
  return out
}

/** One row per aligned pair, so both texts can be shown side by side with line numbers. */
export function diffRows(before: string, after: string): DiffRow[] {
  const lines = diffLines(withoutBlankLines(before), withoutBlankLines(after))
  const rows: DiffRow[] = []
  let left = 1
  let right = 1

  for (let i = 0; i < lines.length;) {
    if (lines[i].kind === 'same') {
      const text = lines[i].text
      rows.push({
        left: { kind: 'same', text, number: left++ },
        right: { kind: 'same', text, number: right++ }
      })
      i++
      continue
    }

    const removes: string[] = []
    const adds: string[] = []
    while (i < lines.length && lines[i].kind !== 'same') {
      if (lines[i].kind === 'remove') removes.push(lines[i].text)
      else adds.push(lines[i].text)
      i++
    }
    for (let k = 0; k < Math.max(removes.length, adds.length); k++) {
      rows.push({
        left:
          k < removes.length
            ? { kind: 'remove', text: removes[k], number: left++ }
            : { kind: 'empty', text: '', number: null },
        right:
          k < adds.length
            ? { kind: 'add', text: adds[k], number: right++ }
            : { kind: 'empty', text: '', number: null }
      })
    }
  }

  return rows
}

/** Blank lines in AI output only separate paragraphs; they would show as noisy empty diff rows. */
function withoutBlankLines(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => line.trim())
    .join('\n')
}
