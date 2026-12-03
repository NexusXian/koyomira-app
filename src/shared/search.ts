import type { ScriptLineDraft, SearchField, SearchInput, Term } from './types'

export interface TextMatch {
  start: number
  end: number
}

/** Returns every match of the query in `text`, in order. */
export type Matcher = (text: string) => TextMatch[]

export class SearchQueryError extends Error {}

/** Same limits as the IPC validators, so a replacement never makes a field unsavable. */
export const TEXT_LIMITS = {
  content: 100_000,
  stageTag: 100,
  jumpNote: 1000,
  optionText: 1000,
  optionNote: 1000,
  chapterTitle: 200,
  chapterText: 5000
} as const

const MAX_MATCHES_PER_FIELD = 10_000

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * ASCII letters, digits and underscore. Only these bound a word: Chinese and Japanese are written
 * without spaces, so for them "whole word" and term matching are plain matching.
 */
export function isWordChar(ch: string | undefined): boolean {
  return ch !== undefined && ch !== '' && /[A-Za-z0-9_]/.test(ch)
}

export interface TermForms {
  /** The spelling to use everywhere. */
  canonical: string
  /** Every spelling of the term, the canonical one first. */
  forms: string[]
}

export function termForms(term: Pick<Term, 'name' | 'aliases' | 'preferredForm'>): TermForms {
  const canonical = term.preferredForm || term.name
  const forms = [
    ...new Set([canonical, term.name, ...term.aliases].map((s) => s.trim()).filter(Boolean))
  ]
  return { canonical, forms }
}

export function isWordBounded(text: string, form: string, at: number): boolean {
  // CJK text has no spaces; a Latin term must still not match inside a longer word.
  const before = !isWordChar(form[0]) || !isWordChar(text[at - 1])
  const after = !isWordChar(form[form.length - 1]) || !isWordChar(text[at + form.length])
  return before && after
}

/** Positions where `form` occurs in `text`. */
export function findForm(text: string, form: string): number[] {
  const out: number[] = []
  if (!form) return out
  for (let at = text.indexOf(form); at !== -1; at = text.indexOf(form, at + form.length)) {
    if (isWordBounded(text, form, at)) out.push(at)
  }
  return out
}

function collect(re: RegExp, text: string): TextMatch[] {
  const out: TextMatch[] = []
  re.lastIndex = 0
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m[0].length === 0) {
      // Zero-width matches (e.g. "^") would loop forever; nothing to highlight or replace.
      re.lastIndex++
      continue
    }
    out.push({ start: m.index, end: m.index + m[0].length })
    if (out.length >= MAX_MATCHES_PER_FIELD) break
  }
  return out
}

/** "/pattern/flags" keeps its own flags; any other text is the pattern itself. */
function parseRegexLiteral(query: string): { source: string; flags: string } | null {
  const m = /^\/(.+)\/([dgimsuvy]*)$/.exec(query)
  return m ? { source: m[1], flags: m[2] } : null
}

/** Compiles a query; regex mode throws SearchQueryError for a pattern JavaScript rejects. */
export function createMatcher(
  opts: Pick<SearchInput, 'query' | 'caseSensitive' | 'wholeWord' | 'regex'>
): Matcher {
  const wholeWord = Boolean(opts.wholeWord)
  const find =
    (re: RegExp): Matcher =>
    (text) => {
      const found = collect(re, text)
      return wholeWord
        ? found.filter(({ start, end }) => !isWordChar(text[start - 1]) && !isWordChar(text[end]))
        : found
    }

  if (opts.regex) {
    if (!opts.query) return () => []
    const literal = parseRegexLiteral(opts.query)
    let source = opts.query
    let flags = `g${opts.caseSensitive ? '' : 'i'}`
    if (literal) {
      source = literal.source
      flags = literal.flags.includes('g') ? literal.flags : `${literal.flags}g`
    }
    try {
      return find(new RegExp(source, flags))
    } catch (err) {
      throw new SearchQueryError(err instanceof Error ? err.message : 'Invalid regular expression')
    }
  }
  if (!opts.query) return () => []
  return find(new RegExp(escapeRegExp(opts.query), `g${opts.caseSensitive ? '' : 'i'}`))
}

/**
 * Replaces every match. A replacement is skipped when it would push the text past `limit`.
 * Resolves null when nothing changed.
 */
export function replaceMatches(
  text: string,
  matcher: Matcher,
  replacement: string,
  limit: number
): { text: string; count: number } | null {
  const matches = matcher(text)
  if (matches.length === 0) return null
  let out = ''
  let cursor = 0
  let count = 0
  for (const { start, end } of matches) {
    out += text.slice(cursor, start)
    const grown = out.length + replacement.length + (text.length - end)
    if (grown <= limit) {
      out += replacement
      count++
    } else {
      out += text.slice(start, end)
    }
    cursor = end
  }
  out += text.slice(cursor)
  return count ? { text: out, count } : null
}

/** Text fields of a line that search and replace can touch. */
export type LineField =
  'line.content' | 'line.stageTag' | 'line.jumpNote' | 'option.text' | 'option.conditionNote'

export const isLineField = (field: string): field is LineField =>
  field.startsWith('line.') || field.startsWith('option.')

/** Upper bound of a replaceable field; the IPC validators enforce the same numbers. Null: not replaceable. */
export function fieldLimit(field: SearchField): number | null {
  switch (field) {
    case 'chapter.title':
      return TEXT_LIMITS.chapterTitle
    case 'chapter.summary':
    case 'chapter.notes':
    case 'chapter.purpose':
      return TEXT_LIMITS.chapterText
    case 'chapter.storyTime':
      return 200
    case 'line.content':
      return TEXT_LIMITS.content
    case 'line.stageTag':
      return TEXT_LIMITS.stageTag
    case 'line.jumpNote':
      return TEXT_LIMITS.jumpNote
    case 'option.text':
      return TEXT_LIMITS.optionText
    case 'option.conditionNote':
      return TEXT_LIMITS.optionNote
    default:
      return null
  }
}

export function lineText(line: ScriptLineDraft, field: LineField, optionIndex = 0): string {
  if (field === 'line.content') return line.content
  if (field === 'line.stageTag') return line.stageTag ?? ''
  if (field === 'line.jumpNote') return line.jumpNote ?? ''
  const option = line.options?.[optionIndex]
  if (field === 'option.text') return option?.text ?? ''
  return option?.conditionNote ?? ''
}

export function setLineText(
  line: ScriptLineDraft,
  field: LineField,
  text: string,
  optionIndex = 0
): ScriptLineDraft {
  if (field === 'line.content') return { ...line, content: text }
  if (field === 'line.stageTag') return { ...line, stageTag: text }
  if (field === 'line.jumpNote') return { ...line, jumpNote: text }
  if (!line.options?.[optionIndex]) return line
  return {
    ...line,
    options: line.options.map((o, i) =>
      i === optionIndex
        ? { ...o, ...(field === 'option.text' ? { text } : { conditionNote: text || undefined }) }
        : o
    )
  }
}

export interface FieldChange {
  field: LineField
  optionIndex: number
  matches: number
  before: string
  after: string
}

/** Every field of the line the replacement would change; an empty array when none. */
export function planLineReplace(
  line: ScriptLineDraft,
  matcher: Matcher,
  replacement: string
): FieldChange[] {
  const out: FieldChange[] = []
  const plan = (field: LineField, optionIndex: number): void => {
    const before = lineText(line, field, optionIndex)
    const result = replaceMatches(before, matcher, replacement, fieldLimit(field)!)
    if (result) out.push({ field, optionIndex, matches: result.count, before, after: result.text })
  }
  plan('line.content', 0)
  if (line.stageTag !== undefined) plan('line.stageTag', 0)
  if (line.jumpNote !== undefined) plan('line.jumpNote', 0)
  line.options?.forEach((_o, i) => {
    plan('option.text', i)
    if (line.options?.[i].conditionNote !== undefined) plan('option.conditionNote', i)
  })
  return out
}

export function applyFieldChanges(
  line: ScriptLineDraft,
  changes: readonly FieldChange[]
): ScriptLineDraft {
  return changes.reduce(
    (next, change) => setLineText(next, change.field, change.after, change.optionIndex),
    line
  )
}

/**
 * Replaces in every text field of the line. Resolves null when the line does not change,
 * so callers can keep the object they have.
 */
export function replaceLineText(
  line: ScriptLineDraft,
  matcher: Matcher,
  replacement: string
): ScriptLineDraft | null {
  const changes = planLineReplace(line, matcher, replacement)
  return changes.length ? applyFieldChanges(line, changes) : null
}
