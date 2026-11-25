export function countWords(
  lines: ReadonlyArray<{ content: string; options?: ReadonlyArray<{ text: string }> }>
): number {
  let total = 0
  const add = (text: string): void => {
    total += text.replace(/\s/g, '').length
  }
  for (const line of lines) {
    add(line.content)
    for (const option of line.options ?? []) add(option.text)
  }
  return total
}
