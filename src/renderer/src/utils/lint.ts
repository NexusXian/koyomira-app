import type {
  Chapter,
  Character,
  ID,
  IssueSeverity,
  ScriptIssue,
  ScriptLineDraft,
  Term,
  Variable
} from '../../../shared/types'
import type { MessageKey } from '../../../shared/messages'
import { isWordChar } from '../../../shared/search'
import type { TFunction } from '../stores/settings'
import { analyzeFlow, scenesInOrder, type FlowAnalysis } from './branching'

export const RULE_IDS = [
  'emptyScene',
  'blankDialogue',
  'blankOption',
  'emptyChoice',
  'invalidCharacter',
  'unknownVariable',
  'brokenTarget',
  'missingTarget',
  'duplicateOption',
  'unusedCharacter',
  'unusedVariable',
  'longDialogue',
  'longStage',
  'todoMarker',
  'duplicateText',
  'placeholder',
  'termAlias',
  'termCase',
  'unreachableLines',
  'unreachableScene',
  'endingBranch'
] as const

export type RuleId = (typeof RULE_IDS)[number]

export const RULE_SEVERITY: Record<RuleId, IssueSeverity> = {
  emptyScene: 'warning',
  blankDialogue: 'warning',
  blankOption: 'warning',
  emptyChoice: 'warning',
  invalidCharacter: 'error',
  unknownVariable: 'error',
  brokenTarget: 'error',
  missingTarget: 'warning',
  duplicateOption: 'info',
  unusedCharacter: 'info',
  unusedVariable: 'info',
  longDialogue: 'info',
  longStage: 'info',
  todoMarker: 'info',
  duplicateText: 'info',
  placeholder: 'warning',
  termAlias: 'warning',
  termCase: 'warning',
  unreachableLines: 'warning',
  unreachableScene: 'warning',
  endingBranch: 'warning'
}

export const RULE_NAME: Record<RuleId, MessageKey> = {
  emptyScene: 'lint.rule.emptyScene',
  blankDialogue: 'lint.rule.blankDialogue',
  blankOption: 'lint.rule.blankOption',
  emptyChoice: 'lint.rule.emptyChoice',
  invalidCharacter: 'lint.rule.invalidCharacter',
  unknownVariable: 'lint.rule.unknownVariable',
  brokenTarget: 'lint.rule.brokenTarget',
  missingTarget: 'lint.rule.missingTarget',
  duplicateOption: 'lint.rule.duplicateOption',
  unusedCharacter: 'lint.rule.unusedCharacter',
  unusedVariable: 'lint.rule.unusedVariable',
  longDialogue: 'lint.rule.longDialogue',
  longStage: 'lint.rule.longStage',
  todoMarker: 'lint.rule.todoMarker',
  duplicateText: 'lint.rule.duplicateText',
  placeholder: 'lint.rule.placeholder',
  termAlias: 'lint.rule.termAlias',
  termCase: 'lint.rule.termCase',
  unreachableLines: 'lint.rule.unreachableLines',
  unreachableScene: 'lint.rule.unreachableScene',
  endingBranch: 'lint.rule.endingBranch'
}

export const RULE_DESCRIPTION: Record<RuleId, MessageKey> = {
  emptyScene: 'lint.ruleDesc.emptyScene',
  blankDialogue: 'lint.ruleDesc.blankDialogue',
  blankOption: 'lint.ruleDesc.blankOption',
  emptyChoice: 'lint.ruleDesc.emptyChoice',
  invalidCharacter: 'lint.ruleDesc.invalidCharacter',
  unknownVariable: 'lint.ruleDesc.unknownVariable',
  brokenTarget: 'lint.ruleDesc.brokenTarget',
  missingTarget: 'lint.ruleDesc.missingTarget',
  duplicateOption: 'lint.ruleDesc.duplicateOption',
  unusedCharacter: 'lint.ruleDesc.unusedCharacter',
  unusedVariable: 'lint.ruleDesc.unusedVariable',
  longDialogue: 'lint.ruleDesc.longDialogue',
  longStage: 'lint.ruleDesc.longStage',
  todoMarker: 'lint.ruleDesc.todoMarker',
  duplicateText: 'lint.ruleDesc.duplicateText',
  placeholder: 'lint.ruleDesc.placeholder',
  termAlias: 'lint.ruleDesc.termAlias',
  termCase: 'lint.ruleDesc.termCase',
  unreachableLines: 'lint.ruleDesc.unreachableLines',
  unreachableScene: 'lint.ruleDesc.unreachableScene',
  endingBranch: 'lint.ruleDesc.endingBranch'
}

const MESSAGE: Record<RuleId, MessageKey> = {
  ...RULE_NAME,
  emptyScene: 'lint.msg.emptyScene',
  blankDialogue: 'lint.msg.blankDialogue',
  blankOption: 'issue.emptyOption',
  emptyChoice: 'issue.emptyChoice',
  invalidCharacter: 'lint.msg.invalidCharacter',
  unknownVariable: 'issue.unknownVariable',
  brokenTarget: 'issue.brokenTarget',
  missingTarget: 'issue.missingTarget',
  duplicateOption: 'lint.msg.duplicateOption',
  unusedCharacter: 'lint.msg.unusedCharacter',
  unusedVariable: 'lint.msg.unusedVariable',
  longDialogue: 'lint.msg.longDialogue',
  longStage: 'lint.msg.longStage',
  todoMarker: 'lint.msg.todoMarker',
  duplicateText: 'lint.msg.duplicateText',
  placeholder: 'lint.msg.placeholder',
  termAlias: 'lint.msg.termAlias',
  termCase: 'lint.msg.termCase',
  unreachableLines: 'issue.unreachableLines',
  unreachableScene: 'issue.unreachableScene',
  endingBranch: 'issue.endingBranch'
}

const LONG_DIALOGUE = 200
const LONG_STAGE = 300
const DUPLICATE_MIN = 10
const TODO = /TODO|FIXME|TBD|XXX|待定|待补|未定/i
const PUNCTUATION_ONLY = /^[\s\p{P}\p{S}]+$/u

export interface ScriptCheckContext {
  chapters: readonly Chapter[]
  linesByChapter: ReadonlyMap<ID, readonly ScriptLineDraft[]>
  characters: readonly Character[]
  variables: readonly Variable[]
  terms: readonly Term[]
  t: TFunction
}

export interface ScriptRule {
  id: RuleId
  check(context: ScriptCheckContext): ScriptIssue[]
}

interface IssueInit {
  chapterId: ID
  lineId?: ID
  detail?: Record<string, string | number>
}

function makeIssue(t: TFunction, id: RuleId, init: IssueInit, n: number): ScriptIssue {
  const detail = init.detail ?? {}
  return {
    // Stable for unchanged text, so ignored issues stay ignored between runs.
    id: `${id}:${init.chapterId}:${init.lineId ?? ''}:${n}`,
    ruleId: id,
    severity: RULE_SEVERITY[id],
    chapterId: init.chapterId,
    lineId: init.lineId,
    message: t(MESSAGE[id], detail),
    detail
  }
}

function rule(
  id: RuleId,
  check: (ctx: ScriptCheckContext, add: (init: IssueInit) => void) => void
): ScriptRule {
  return {
    id,
    check: (ctx) => {
      const found: IssueInit[] = []
      check(ctx, (init) => found.push(init))
      return found.map((init, n) => makeIssue(ctx.t, id, init, n))
    }
  }
}

/** Every line of every scene, in reading order. */
function eachLine(
  ctx: ScriptCheckContext,
  visit: (scene: Chapter, line: ScriptLineDraft, index: number) => void
): void {
  for (const scene of scenesInOrder(ctx.chapters)) {
    const lines = ctx.linesByChapter.get(scene.id) ?? []
    lines.forEach((line, index) => visit(scene, line, index))
  }
}

/** Spoken text, stage text and option texts of a line. */
function textsOf(line: ScriptLineDraft): string[] {
  return [line.content, ...(line.options ?? []).map((o) => o.text)]
}

/** False for a project that has no script yet, where "unused" would flag everything. */
const hasLines = (ctx: ScriptCheckContext): boolean =>
  [...ctx.linesByChapter.values()].some((lines) => lines.length > 0)

interface TermForms {
  canonical: string
  forms: string[]
}

export function termForms(term: Term): TermForms {
  const canonical = term.preferredForm || term.name
  const forms = [
    ...new Set([canonical, term.name, ...term.aliases].map((s) => s.trim()).filter(Boolean))
  ]
  return { canonical, forms }
}

function bounded(text: string, form: string, at: number): boolean {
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
    if (bounded(text, form, at)) out.push(at)
  }
  return out
}

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Spellings of a Latin term that differ only in case from a known form. */
function findCaseVariants(text: string, form: string, known: ReadonlySet<string>): string[] {
  if (!/[a-z]/i.test(form)) return []
  const out: string[] = []
  for (const m of text.matchAll(new RegExp(escapeRegExp(form), 'gi'))) {
    const at = m.index
    if (known.has(m[0]) || !bounded(text, m[0], at)) continue
    if (!out.includes(m[0])) out.push(m[0])
  }
  return out
}

export const SCRIPT_RULES: ScriptRule[] = [
  rule('emptyScene', (ctx, add) => {
    for (const scene of scenesInOrder(ctx.chapters)) {
      if (!(ctx.linesByChapter.get(scene.id) ?? []).length) add({ chapterId: scene.id })
    }
  }),
  rule('blankDialogue', (ctx, add) =>
    eachLine(ctx, (scene, line) => {
      if (line.type === 'dialogue' && !line.content.trim())
        add({ chapterId: scene.id, lineId: line.id })
    })
  ),
  rule('invalidCharacter', (ctx, add) => {
    const known = new Set(ctx.characters.map((c) => c.id))
    eachLine(ctx, (scene, line) => {
      if (line.type === 'dialogue' && line.characterId && !known.has(line.characterId)) {
        add({ chapterId: scene.id, lineId: line.id })
      }
    })
  }),
  rule('duplicateOption', (ctx, add) =>
    eachLine(ctx, (scene, line) => {
      const seen = new Set<string>()
      for (const option of line.options ?? []) {
        const key = option.text.trim()
        if (key && seen.has(key)) {
          add({ chapterId: scene.id, lineId: line.id, detail: { text: key } })
        }
        seen.add(key)
      }
    })
  ),
  rule('unusedCharacter', (ctx, add) => {
    if (!hasLines(ctx)) return
    const speaking = new Set<ID>()
    eachLine(ctx, (_scene, line) => {
      if (line.type === 'dialogue' && line.characterId) speaking.add(line.characterId)
    })
    for (const c of ctx.characters) {
      if (!speaking.has(c.id)) add({ chapterId: '', detail: { name: c.name } })
    }
  }),
  rule('unusedVariable', (ctx, add) => {
    if (!hasLines(ctx)) return
    const used = new Set<ID>()
    eachLine(ctx, (_scene, line) => {
      for (const r of [
        ...(line.conditions ?? []),
        ...(line.effects ?? []),
        ...(line.options ?? []).flatMap((o) => [...(o.conditions ?? []), ...(o.effects ?? [])])
      ]) {
        used.add(r.variableId)
      }
    })
    for (const v of ctx.variables) {
      if (!used.has(v.id)) add({ chapterId: '', detail: { name: v.name } })
    }
  }),
  rule('longDialogue', (ctx, add) =>
    eachLine(ctx, (scene, line) => {
      const n = line.content.replace(/\s/g, '').length
      if (line.type === 'dialogue' && n > LONG_DIALOGUE) {
        add({ chapterId: scene.id, lineId: line.id, detail: { n, max: LONG_DIALOGUE } })
      }
    })
  ),
  rule('longStage', (ctx, add) =>
    eachLine(ctx, (scene, line) => {
      const n = line.content.replace(/\s/g, '').length
      if (line.type === 'stage' && n > LONG_STAGE) {
        add({ chapterId: scene.id, lineId: line.id, detail: { n, max: LONG_STAGE } })
      }
    })
  ),
  rule('todoMarker', (ctx, add) =>
    eachLine(ctx, (scene, line) => {
      if (textsOf(line).some((text) => TODO.test(text)))
        add({ chapterId: scene.id, lineId: line.id })
    })
  ),
  rule('duplicateText', (ctx, add) => {
    const keyOf = (line: ScriptLineDraft): string | null => {
      if (line.type !== 'dialogue' && line.type !== 'stage') return null
      const key = line.content.trim().replace(/\s+/g, ' ')
      return key.length >= DUPLICATE_MIN ? key : null
    }
    const count = new Map<string, number>()
    eachLine(ctx, (_scene, line) => {
      const key = keyOf(line)
      if (key) count.set(key, (count.get(key) ?? 0) + 1)
    })
    eachLine(ctx, (scene, line) => {
      const key = keyOf(line)
      const total = key ? (count.get(key) ?? 0) : 0
      if (key && total > 1) add({ chapterId: scene.id, lineId: line.id, detail: { n: total } })
    })
  }),
  rule('placeholder', (ctx, add) =>
    eachLine(ctx, (scene, line) => {
      if (line.type !== 'choice' && line.content.trim() && PUNCTUATION_ONLY.test(line.content)) {
        add({ chapterId: scene.id, lineId: line.id })
      }
    })
  ),
  rule('termAlias', (ctx, add) =>
    eachLine(ctx, (scene, line) => {
      const text = textsOf(line).join('\n')
      for (const term of ctx.terms) {
        const { canonical, forms } = termForms(term)
        const aliases = forms.filter((f) => f !== canonical)
        const hits = aliases
          .map((alias) => ({ alias, n: findForm(text, alias).length }))
          .filter((h) => h.n > 0)
        for (const hit of hits) {
          add({
            chapterId: scene.id,
            lineId: line.id,
            detail: { term: canonical, alias: hit.alias }
          })
        }
      }
    })
  ),
  rule('termCase', (ctx, add) =>
    eachLine(ctx, (scene, line) => {
      const text = textsOf(line).join('\n')
      for (const term of ctx.terms) {
        const { canonical, forms } = termForms(term)
        const known = new Set(forms)
        for (const form of forms) {
          for (const found of findCaseVariants(text, form, known)) {
            add({ chapterId: scene.id, lineId: line.id, detail: { term: canonical, found } })
          }
        }
      }
    })
  )
]

/** Runs every rule plus the flow analysis; issues come in reading order. */
export function runScriptChecks(ctx: ScriptCheckContext): ScriptIssue[] {
  const flow: FlowAnalysis = analyzeFlow(ctx.chapters, ctx.linesByChapter, ctx.variables)
  const flowIssues = flow.issues.map((i, n) =>
    makeIssue(ctx.t, i.kind as RuleId, { chapterId: i.chapterId, lineId: i.lineId }, n)
  )
  const issues = [...flowIssues, ...SCRIPT_RULES.flatMap((r) => r.check(ctx))]
  const sceneOrder = new Map(scenesInOrder(ctx.chapters).map((s, i) => [s.id, i]))
  const lineOrder = (issue: ScriptIssue): number => {
    const lines = ctx.linesByChapter.get(issue.chapterId)
    const index = issue.lineId ? (lines?.findIndex((l) => l.id === issue.lineId) ?? -1) : -1
    return index
  }
  return issues.sort(
    (a, b) =>
      (sceneOrder.get(a.chapterId) ?? -1) - (sceneOrder.get(b.chapterId) ?? -1) ||
      lineOrder(a) - lineOrder(b)
  )
}

/** Occurrences of every spelling of each term in the lines. */
export function countTermUsage(
  terms: readonly Term[],
  lines: Iterable<ScriptLineDraft>
): Map<ID, number> {
  const counts = new Map<ID, number>(terms.map((t) => [t.id, 0]))
  const matchers = terms.map((term) => ({ id: term.id, forms: termForms(term).forms }))
  for (const line of lines) {
    const text = textsOf(line).join('\n')
    for (const m of matchers) {
      const n = m.forms.reduce((sum, form) => sum + findForm(text, form).length, 0)
      if (n) counts.set(m.id, (counts.get(m.id) ?? 0) + n)
    }
  }
  return counts
}

/** Identifies an issue across runs, without the per-line sequence number. */
export const issueKey = (issue: ScriptIssue): string =>
  `${issue.ruleId}|${issue.chapterId}|${issue.lineId ?? ''}|${issue.detail ? JSON.stringify(issue.detail) : ''}`
