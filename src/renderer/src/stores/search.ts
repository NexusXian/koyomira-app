import { create } from 'zustand'
import type {
  ID,
  ReplaceInput,
  ReplaceItem,
  ReplaceTargetKind,
  SearchField,
  SearchInput,
  SearchKind,
  SearchResult
} from '../../../shared/types'
import type { MessageKey } from '../../../shared/messages'
import {
  applyFieldChanges,
  createMatcher,
  fieldLimit,
  type LineField,
  lineText,
  planLineReplace,
  setLineText
} from '../../../shared/search'
import { t, type TFunction } from './settings'
import { useWorkspace } from './workspace'

const SEARCH_DEBOUNCE_MS = 250
const ALL_KINDS: readonly SearchKind[] = [
  'lines',
  'chapters',
  'project',
  'outline',
  'characters',
  'variables',
  'terms'
]
const LINE_FIELDS: readonly string[] = [
  'line.content',
  'line.stageTag',
  'line.jumpNote',
  'option.text',
  'option.conditionNote'
]

export const FIELD_KEY: Record<SearchField, MessageKey> = {
  'line.content': 'search.field.line',
  'line.stageTag': 'search.field.stageTag',
  'line.jumpNote': 'search.field.jumpNote',
  'option.text': 'search.field.option',
  'option.conditionNote': 'search.field.optionNote',
  'chapter.title': 'search.field.chapterTitle',
  'chapter.summary': 'search.field.chapterSummary',
  'chapter.notes': 'search.field.chapterNotes',
  'chapter.purpose': 'search.field.chapterPurpose',
  'chapter.storyTime': 'search.field.storyTime',
  'project.title': 'search.field.projectTitle',
  'project.subtitle': 'search.field.projectSubtitle',
  'project.description': 'search.field.projectDescription',
  outline: 'search.field.outline',
  'character.name': 'search.field.characterName',
  'character.firstPerson': 'search.field.firstPerson',
  'character.speechStyle': 'search.field.speechStyle',
  'character.profile': 'search.field.profile',
  'variable.name': 'search.field.variableName',
  'variable.description': 'search.field.variableDescription',
  'term.name': 'search.field.termName',
  'term.aliases': 'search.field.termAliases',
  'term.description': 'search.field.termDescription'
}

export const KIND_KEY: Record<SearchKind, MessageKey> = {
  lines: 'search.kind.lines',
  chapters: 'search.kind.chapters',
  project: 'search.kind.project',
  outline: 'search.kind.outline',
  characters: 'search.kind.characters',
  variables: 'search.kind.variables',
  terms: 'search.kind.terms'
}

/** The speaker or field a result sits in. */
export function resultLabel(r: SearchResult, t: TFunction): string {
  if (r.field !== 'line.content') return t(FIELD_KEY[r.field])
  if (r.lineType === 'dialogue') {
    if (r.narration) return t('speaker.narration')
    return r.speaker ?? t('speaker.none')
  }
  return r.lineType ? t(`line.${r.lineType}`) : t('search.field.line')
}

/** A replacement the user asked for, shown for confirmation before it runs. */
export interface ReplaceRequest {
  matches: number
  items: ReplaceItem[]
  /** Scenes that receive a snapshot because they change outside the editor. */
  snapshotCount: number
  apply(): Promise<void>
}

interface Options {
  query: string
  replacement: string
  caseSensitive: boolean
  wholeWord: boolean
  regex: boolean
  /** null searches every kind of text. */
  kinds: SearchKind[] | null
}

interface SearchState extends Options {
  open: boolean
  results: SearchResult[]
  searching: boolean
  error: string | null
  /** Index of the result that Enter and the scope actions apply to. */
  selected: number | null
  request: ReplaceRequest | null
  busy: boolean
  notice: string | null
  show(open: boolean): void
  set(options: Partial<Options>): void
  toggleKind(kind: SearchKind): void
  run(): Promise<void>
  select(index: number | null): void
  clearNotice(): void
  /** Replaces the selected match in the editor as one undoable step. */
  replaceSelected(): Promise<void>
  /** Prepares a replacement in the selected result's scene, its chapter, or the whole project. */
  requestReplace(scope: ReplaceTargetKind): Promise<void>
  confirmReplace(): Promise<void>
  cancelReplace(): void
}

let timer: ReturnType<typeof setTimeout> | null = null
// Only the latest search may write its results.
let seq = 0

const message = (err: unknown): string => (err instanceof Error ? err.message : String(err))

interface LineTarget {
  field: LineField
  sceneId: ID
  lineId: ID
}

/** Where a result sits in the script, or null when it is a title, a name or the outline. */
function lineTarget(r: SearchResult): LineTarget | null {
  if (!r.lineId || !r.sceneId || !LINE_FIELDS.includes(r.field)) return null
  return { field: r.field as LineField, sceneId: r.sceneId, lineId: r.lineId }
}

export const useSearch = create<SearchState>((set, get) => {
  const fail = (err: unknown): void => set({ error: message(err), busy: false })

  const run = async (): Promise<void> => {
    const projectId = useWorkspace.getState().activeProjectId
    const { query, caseSensitive, wholeWord, regex, kinds } = get()
    if (!projectId || !query.trim()) {
      set({ results: [], searching: false, error: null, selected: null })
      return
    }
    const mine = ++seq
    set({ searching: true })
    try {
      // Search the text as edited, not as last saved.
      await useWorkspace.getState().flush()
      const input: SearchInput = {
        projectId,
        query,
        caseSensitive,
        wholeWord,
        regex,
        scope: { kinds: kinds ?? undefined }
      }
      const results = await window.api.search.search(input)
      if (mine !== seq) return
      set({ results, searching: false, error: null, selected: null })
    } catch (err) {
      if (mine === seq) set({ results: [], searching: false, error: message(err) })
    }
  }

  const schedule = (): void => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      void run()
    }, SEARCH_DEBOUNCE_MS)
  }

  const afterReplace = async (matches: number, snapshotCount: number): Promise<void> => {
    const key = snapshotCount ? 'search.replacedSnapshots' : 'search.replaced'
    const selected = get().selected
    set({ notice: t(key, { n: matches, scenes: snapshotCount }), request: null, busy: false })
    await run()
    const { results } = get()
    const next = selected !== null && results[selected] ? selected : results[0] ? 0 : null
    set({ selected: next })
  }

  /** The scene of the selected result, and its chapter when it has one. */
  const targetOf = (
    scope: ReplaceTargetKind,
    r: SearchResult | undefined
  ): ReplaceInput['target'] => {
    if (scope === 'project') return undefined
    if (!r?.chapterId) throw new Error(t('search.noTarget'))
    if (scope === 'scene') return { kind: 'scene', id: r.chapterId }
    const parent = useWorkspace.getState().chapters.find((c) => c.id === r.chapterId)?.parentId
    return parent ? { kind: 'chapter', id: parent } : { kind: 'scene', id: r.chapterId }
  }

  return {
    open: false,
    query: '',
    replacement: '',
    caseSensitive: false,
    wholeWord: false,
    regex: false,
    kinds: null,
    results: [],
    searching: false,
    error: null,
    selected: null,
    request: null,
    busy: false,
    notice: null,

    show: (open) => {
      if (!open && timer) {
        clearTimeout(timer)
        timer = null
      }
      set({ open, selected: null })
    },

    set: (options) => {
      set(options)
      if (
        'kinds' in options ||
        'query' in options ||
        'caseSensitive' in options ||
        'wholeWord' in options ||
        'regex' in options
      ) {
        schedule()
      }
    },

    toggleKind: (kind) => {
      const current = get().kinds ?? ALL_KINDS
      const next = current.includes(kind) ? current.filter((k) => k !== kind) : [...current, kind]
      set({ kinds: next.length === ALL_KINDS.length ? null : next })
      schedule()
    },

    run,

    select: (index) => set({ selected: index }),

    clearNotice: () => set({ notice: null }),

    replaceSelected: async () => {
      const s = get()
      const r = s.selected !== null ? s.results[s.selected] : undefined
      const where = r && lineTarget(r)
      if (!r || s.busy) return
      if (!where) {
        set({ error: t('search.cannotReplace') })
        return
      }
      set({ busy: true, error: null })
      try {
        if (useWorkspace.getState().activeChapterId !== where.sceneId) {
          await useWorkspace.getState().openChapter(where.sceneId)
        }
        const ws = useWorkspace.getState()
        const line = ws.lines.find((l) => l.id === where.lineId)
        const optionIndex = line
          ? where.field.startsWith('option.')
            ? (line.options ?? []).findIndex((_, i) => lineText(line, where.field, i) === r.content)
            : 0
          : -1
        // The text may have changed since the search; the match is then no longer where it was.
        if (!line || optionIndex < 0 || lineText(line, where.field, optionIndex) !== r.content) {
          throw new Error(t('search.staleMatch'))
        }
        const match = createMatcher(s)(r.content).find(
          (m) => m.start === r.matchStart && m.end === r.matchEnd
        )
        if (!match) throw new Error(t('search.staleMatch'))
        const after = r.content.slice(0, match.start) + s.replacement + r.content.slice(match.end)
        if (after.length > (fieldLimit(where.field) ?? 0)) throw new Error(t('search.tooLong'))
        const next = setLineText(line, where.field, after, optionIndex)
        useWorkspace.getState().setLines(
          ws.lines.map((l) => (l.id === line.id ? next : l)),
          {
            action: 'replace',
            lineId: line.id
          }
        )
        useWorkspace.getState().requestFocusLine(line.id)
        await afterReplace(1, 0)
      } catch (err) {
        fail(err)
      }
    },

    requestReplace: async (scope) => {
      const s = get()
      const r = s.selected !== null ? s.results[s.selected] : undefined
      if (s.busy) return
      if (!s.query.trim()) {
        set({ error: t('search.emptyQuery') })
        return
      }
      if (useWorkspace.getState().activeBranchId) {
        set({ error: t('search.branchReplaceDisabled') })
        return
      }
      set({ busy: true, error: null })
      try {
        const projectId = useWorkspace.getState().activeProjectId
        if (!projectId) return
        const input: ReplaceInput = {
          projectId,
          query: s.query,
          caseSensitive: s.caseSensitive,
          wholeWord: s.wholeWord,
          regex: s.regex,
          replacement: s.replacement,
          scope: { kinds: ['lines', 'chapters'] },
          target: targetOf(scope, r)
        }
        // The open scene is replaced in the editor, so the change stays in its undo history.
        const activeId = useWorkspace.getState().activeChapterId
        if (scope === 'scene' && r?.sceneId && activeId === r.sceneId) {
          const matcher = createMatcher(s)
          const items: ReplaceItem[] = []
          const nextLines = useWorkspace.getState().lines.map((line) => {
            const changes = planLineReplace(line, matcher, s.replacement)
            for (const c of changes) {
              items.push({
                chapterId: r.sceneId!,
                chapterTitle: r.chapterTitle,
                sceneId: r.sceneId!,
                lineId: line.id,
                field: c.field,
                matches: c.matches,
                before: c.before,
                after: c.after
              })
            }
            return applyFieldChanges(line, changes)
          })
          const matches = items.reduce((n, i) => n + i.matches, 0)
          set({
            busy: false,
            request: {
              matches,
              items,
              snapshotCount: 0,
              apply: async () => {
                useWorkspace.getState().setLines(nextLines, { action: 'replace' })
                await afterReplace(matches, 0)
              }
            }
          })
          return
        }
        // Everything else changes the database directly: flush first so nothing is overwritten later.
        await useWorkspace.getState().flush()
        const plan = await window.api.search.previewReplace(input)
        set({
          busy: false,
          request: {
            matches: plan.matches,
            items: plan.items,
            snapshotCount: plan.sceneIds.length,
            apply: async () => {
              set({ busy: true })
              try {
                await window.api.search.replace(input)
                const ws = useWorkspace.getState()
                if (ws.activeChapterId && plan.sceneIds.includes(ws.activeChapterId)) {
                  await ws.reloadActiveLines()
                }
                await ws.refreshChapters()
                await afterReplace(plan.matches, plan.sceneIds.length)
              } catch (err) {
                fail(err)
              }
            }
          }
        })
      } catch (err) {
        fail(err)
      }
    },

    confirmReplace: async () => {
      const { request } = get()
      if (!request) return
      await request.apply()
    },

    cancelReplace: () => set({ request: null })
  }
})
