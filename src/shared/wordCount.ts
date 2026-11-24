export function countWords(lines: ReadonlyArray<{ content: string }>): number {
  let total = 0
  for (const line of lines) total += line.content.replace(/\s/g, '').length
  return total
}
