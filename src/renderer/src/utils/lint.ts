import type {
  Chapter,
  Character,
  ID,
  IssueSeverity,
  PlotThread,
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
  'endingBranch',
  'storyTimeBackwards',
  'threadOverdue',
  'threadUnresolved',
  'threadOrder'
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
  endingBranch: 'warning',
  storyTimeBackwards: 'warning',
  threadOverdue: 'warning',
  threadUnresolved: 'warning',
  threadOrder: 'warning'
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
  endingBranch: 'lint.rule.endingBranch',
  storyTimeBackwards: 'lint.rule.storyTimeBackwards',
  threadOverdue: 'lint.rule.threadOverdue',
  threadUnresolved: 'lint.rule.threadUnresolved',
  threadOrder: 'lint.rule.threadOrder'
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
  endingBranch: 'lint.ruleDesc.endingBranch',
  storyTimeBackwards: 'lint.ruleDesc.storyTimeBackwards',
  threadOverdue: 'lint.ruleDesc.threadOverdue',
  threadUnresolved: 'lint.ruleDesc.threadUnresolved',
  threadOrder: 'lint.ruleDesc.threadOrder'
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
  endingBranch: 'issue.endingBranch',
  storyTimeBackwards: 'lint.msg.storyTimeBackwards',
  threadOverdue: 'lint.msg.threadOverdue',
  threadUnresolved: 'lint.msg.threadUnresolved',
  threadOrder: 'lint.msg.threadOrder'
}

const LONG_DIALOGUE = 200
const LONG_STAGE = 300
const DUPLICATE_MIN = 10
const TODO = /TODO|FIXME|TBD|XXX|待定|待补|未定/i
const PUNCTUATION_ONLY = /^[\s\p{P}\p{S}]+$/u

const CN_DIGITS: Record<string, number> = {
  零: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9
}

/** 1-999 from Chinese numerals such as 十二, 二十三 or 一百零五. */
function chineseNumber(text: string): number | null {
  if (!text) return null
  if (text.includes('百')) {
    const [head, tail = ''] = text.split('百')
    const hundreds = head ? (CN_DIGITS[head] ?? null) : 1
    if (hundreds === null) return null
    const rest = tail.replace(/^零/, '')
    if (!rest) return hundreds * 100
    const tens = chineseNumber(rest)
    return tens === null ? null : hundreds * 100 + tens
  }
  if (text.includes('十')) {
    const [head, tail] = text.split('十')
    const tens = head ? (CN_DIGITS[head] ?? null) : 1
    const units = tail ? (CN_DIGITS[tail] ?? null) : 0
    return tens === null || units === null ? null : tens * 10 + units
  }
  return CN_DIGITS[text] ?? null
}

const PERIODS: Array<{ pattern: RegExp; value: number }> = [
  { pattern: /凌晨/, value: 0 },
  { pattern: /清晨|早晨|早上|morning/i, value: 1 },
  { pattern: /上午/, value: 2 },
  { pattern: /中午|noon/i, value: 3 },
  { pattern: /午后|下午|afternoon/i, value: 4 },
  { pattern: /傍晚|黄昏|evening|dusk/i, value: 5 },
  { pattern: /晚上|夜晚|night/i, value: 6 },
  { pattern: /深夜|midnight/i, value: 7 }
]

/**
 * A rough ordering key for free-form story times: day number first, then the part of day.
 * Returns null when the text has neither, so unset times are not compared.
 */
export function storyTimeKey(text: string): number | null {
  const value = text.trim()
  if (!value) return null
  let day: number | null = null
  const arabic = value.match(/(?:第\s*)?(\d+)\s*[天日]|day\s*(\d+)/i)
  if (arabic) day = Number(arabic[1] ?? arabic[2])
  else {
    const chinese = value.match(/第\s*([零一二两三四五六七八九十百]+)\s*[天日]/)
    if (chinese) day = chineseNumber(chinese[1])
  }
  const period = PERIODS.find((p) => p.pattern.test(value))?.value ?? null
  if (day === null && period === null) return null
  return (day ?? 0) * 10 + (period ?? 5)
}

export interface ScriptCheckContext {
  chapters: readonly Chapter[]
  linesByChapter: ReadonlyMap<ID, readonly ScriptLineDraft[]>
  characters: readonly Character[]
  variables: readonly Variable[]
  terms: readonly Term[]
  threads: readonly PlotThread[]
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
  ),
  rule('storyTimeBackwards', (ctx, add) => {
    let previous: { scene: Chapter; key: number } | null = null
    for (const scene of scenesInOrder(ctx.chapters)) {
      const key = storyTimeKey(scene.storyTime)
      if (key === null) continue
      if (previous && key < previous.key) {
        add({
          chapterId: scene.id,
          detail: { before: previous.scene.title, time: scene.storyTime }
        })
      }
      previous = { scene, key }
    }
  }),
  rule('threadOverdue', (ctx, add) => {
    if (!ctx.threads.length) return
    const scenes = scenesInOrder(ctx.chapters)
    const position = new Map(scenes.map((s, i) => [s.id, i]))
    const last = scenes.length - 1
    for (const thread of ctx.threads) {
      if (thread.status === 'resolved' || thread.status === 'abandoned') continue
      if (!thread.plannedChapterId || thread.resolvedChapterId) continue
      const at = position.get(thread.plannedChapterId)
      if (at !== undefined && at < last) {
        add({ chapterId: thread.plannedChapterId, detail: { name: thread.title } })
      }
    }
  }),
  rule('threadUnresolved', (ctx, add) => {
    for (const thread of ctx.threads) {
      if (thread.status !== 'resolved' || thread.resolvedChapterId) continue
      add({
        chapterId: thread.firstChapterId ?? thread.plannedChapterId ?? '',
        detail: { name: thread.title }
      })
    }
  }),
  rule('threadOrder', (ctx, add) => {
    const scenes = scenesInOrder(ctx.chapters)
    const position = new Map(scenes.map((s, i) => [s.id, i]))
    for (const thread of ctx.threads) {
      if (!thread.firstChapterId || !thread.resolvedChapterId) continue
      const first = position.get(thread.firstChapterId)
      const resolved = position.get(thread.resolvedChapterId)
      if (first !== undefined && resolved !== undefined && resolved < first) {
        add({
          chapterId: thread.resolvedChapterId,
          detail: { name: thread.title }
        })
      }
    }
  })
]

export interface CharacterAppearance {
  characterId: ID
  name: string
  firstScene: string
  lastScene: string
  /** Number of scenes with at least one line by the character. */
  scenes: number
  lines: number
}

export interface ContinuityReport {
  characters: CharacterAppearance[]
  /** Scenes whose story time is empty, so the order check cannot see them. */
  scenesWithoutTime: number
}

/** Project-level record of where each character speaks, shown beside the checks. */
export function buildContinuityReport(ctx: ScriptCheckContext): ContinuityReport {
  const scenes = scenesInOrder(ctx.chapters)
  const order = new Map(scenes.map((s, i) => [s.id, i]))
  const titles = new Map(scenes.map((s) => [s.id, s.title]))
  const seen = new Map<ID, { first: number; last: number; scenes: Set<ID>; lines: number }>()
  for (const scene of scenes) {
    for (const line of ctx.linesByChapter.get(scene.id) ?? []) {
      if (line.type !== 'dialogue' || !line.characterId) continue
      const at = order.get(scene.id) ?? 0
      const entry = seen.get(line.characterId)
      if (entry) {
        entry.first = Math.min(entry.first, at)
        entry.last = Math.max(entry.last, at)
        entry.scenes.add(scene.id)
        entry.lines++
      } else {
        seen.set(line.characterId, {
          first: at,
          last: at,
          scenes: new Set([scene.id]),
          lines: 1
        })
      }
    }
  }
  const characters = ctx.characters.map((character): CharacterAppearance => {
    const entry = seen.get(character.id)
    const firstScene = entry ? (titles.get(scenes[entry.first].id) ?? '') : ''
    const lastScene = entry ? (titles.get(scenes[entry.last].id) ?? '') : ''
    return {
      characterId: character.id,
      name: character.name,
      firstScene,
      lastScene,
      scenes: entry?.scenes.size ?? 0,
      lines: entry?.lines ?? 0
    }
  })
  return {
    characters,
    scenesWithoutTime: scenes.filter((s) => !s.storyTime.trim()).length
  }
}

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
