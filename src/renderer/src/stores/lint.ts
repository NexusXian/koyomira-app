import { create } from 'zustand'
import type { ID, ScriptIssue, ScriptLineDraft } from '../../../shared/types'
import { t } from './settings'
import { useWorkspace } from './workspace'
import {
  buildContinuityReport,
  issueKey,
  runScriptChecks,
  type ContinuityReport,
  type ScriptCheckContext
} from '../utils/lint'

const STORAGE_PREFIX = 'koyomira.lint.ignored.'

interface LintState {
  issues: ScriptIssue[]
  /** Character appearance record and scene-time coverage for the current project. */
  report: ContinuityReport | null
  /** True once a check has run for the current project. */
  checked: boolean
  running: boolean
  error: string | null
  /** Keys of issues the user dismissed. */
  ignored: string[]
  run(): Promise<void>
  ignore(issue: ScriptIssue): void
  unignore(key: string): void
  clearIgnored(): void
}

const loadIgnored = (projectId: ID): string[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_PREFIX + projectId) ?? '[]') as unknown
    return Array.isArray(saved) ? saved.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export const useLint = create<LintState>((set, get) => {
  // Only the latest run may write its result.
  let seq = 0
  return {
    issues: [],
    report: null,
    checked: false,
    running: false,
    error: null,
    ignored: [],

    run: async () => {
      const projectId = useWorkspace.getState().activeProjectId
      if (!projectId) return
      const mine = ++seq
      set({ running: true, error: null })
      try {
        const ws = useWorkspace.getState()
        await ws.flush()
        const [saved, terms, threads] = await Promise.all([
          window.api.lines.listProject(projectId),
          window.api.terms.list(projectId),
          window.api.threads.list(projectId)
        ])
        if (mine !== seq) return
        const wsNow = useWorkspace.getState()
        const byChapter = new Map<ID, ScriptLineDraft[]>()
        for (const line of saved) {
          byChapter.set(line.chapterId, [...(byChapter.get(line.chapterId) ?? []), line])
        }
        // The open scene may have edits that are not saved yet.
        if (wsNow.activeChapterId) byChapter.set(wsNow.activeChapterId, wsNow.lines)
        const context: ScriptCheckContext = {
          chapters: wsNow.chapters,
          linesByChapter: byChapter,
          characters: wsNow.characters,
          variables: wsNow.variables,
          terms,
          threads,
          t
        }
        const ignored = new Set(loadIgnored(projectId))
        const issues = runScriptChecks(context).filter((issue) => !ignored.has(issueKey(issue)))
        set({
          issues,
          report: buildContinuityReport(context),
          ignored: [...ignored],
          checked: true,
          running: false
        })
      } catch (err) {
        if (mine !== seq) return
        set({
          running: false,
          checked: true,
          error: err instanceof Error ? err.message : String(err)
        })
      }
    },

    ignore: (issue) => {
      const key = issueKey(issue)
      const ignored = [...get().ignored, key]
      const projectId = useWorkspace.getState().activeProjectId
      if (projectId) localStorage.setItem(STORAGE_PREFIX + projectId, JSON.stringify(ignored))
      set({ ignored, issues: get().issues.filter((i) => issueKey(i) !== key) })
    },

    unignore: (key) => {
      const ignored = get().ignored.filter((k) => k !== key)
      const projectId = useWorkspace.getState().activeProjectId
      if (projectId) localStorage.setItem(STORAGE_PREFIX + projectId, JSON.stringify(ignored))
      set({ ignored })
      void get().run()
    },

    clearIgnored: () => {
      const projectId = useWorkspace.getState().activeProjectId
      if (projectId) localStorage.removeItem(STORAGE_PREFIX + projectId)
      set({ ignored: [] })
      void get().run()
    }
  }
})
