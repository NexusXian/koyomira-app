import { create } from 'zustand'
import type { ID, Term, TermInput } from '../../../shared/types'
import { useWorkspace } from './workspace'

interface TermsState {
  terms: Term[]
  /** Project the list belongs to; null until a project is opened. */
  projectId: ID | null
  load(projectId: ID): Promise<void>
  create(input: TermInput): Promise<boolean>
  update(id: ID, input: TermInput): Promise<boolean>
  remove(id: ID): Promise<void>
}

/** Shows the error in the app's error bar. */
export const reportError = (err: unknown): void => {
  useWorkspace.setState({ error: err instanceof Error ? err.message : String(err) })
}

export const useTerms = create<TermsState>((set, get) => {
  const guarded = async (fn: () => Promise<unknown>): Promise<boolean> => {
    try {
      await fn()
      return true
    } catch (err) {
      reportError(err)
      return false
    }
  }
  return {
    terms: [],
    projectId: null,

    load: async (projectId) => {
      try {
        const terms = await window.api.terms.list(projectId)
        if (useWorkspace.getState().activeProjectId === projectId) {
          set({ terms, projectId })
        }
      } catch (err) {
        reportError(err)
      }
    },

    create: (input) =>
      guarded(async () => {
        const projectId = get().projectId
        if (!projectId) throw new Error('No project is open')
        const term = await window.api.terms.create(projectId, input)
        set((s) => ({ terms: [...s.terms, term] }))
      }),

    update: (id, input) =>
      guarded(async () => {
        const term = await window.api.terms.update(id, input)
        set((s) => ({ terms: s.terms.map((x) => (x.id === id ? term : x)) }))
      }),

    remove: (id) =>
      guarded(async () => {
        await window.api.terms.remove(id)
        set((s) => ({ terms: s.terms.filter((x) => x.id !== id) }))
      }).then(() => {})
  }
})
