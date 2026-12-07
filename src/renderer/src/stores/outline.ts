import { create } from 'zustand'
import type { ID } from '../../../shared/types'
import type { SaveStatus } from './workspace'

const SAVE_DEBOUNCE_MS = 1000
const VIEW_KEY = 'koyomira.outline.view'

export type OutlineView = 'rich' | 'markdown' | 'mindmap' | 'board'
export const OUTLINE_VIEWS: readonly OutlineView[] = ['rich', 'markdown', 'mindmap', 'board']

interface OutlineState {
  projectId: ID | null
  content: string
  /** Bumped when content is replaced from outside the active view (load). */
  revision: number
  loading: boolean
  status: SaveStatus
  error: string | null
  view: OutlineView
  load(projectId: ID): Promise<void>
  setContent(content: string): void
  /** Replaces the document from outside the active view, which then reloads. */
  replaceContent(content: string): void
  flush(): Promise<boolean>
  /** Drops pending edits for a project that is being deleted. */
  discard(projectId: ID): void
  setView(view: OutlineView): void
}

let saveTimer: ReturnType<typeof setTimeout> | null = null
let inFlight: Promise<boolean> | null = null
let editSeq = 0

function initialView(): OutlineView {
  const saved = localStorage.getItem(VIEW_KEY) as OutlineView | null
  return saved && OUTLINE_VIEWS.includes(saved) ? saved : 'rich'
}

export const useOutline = create<OutlineState>((set, get) => {
  const write = async (): Promise<boolean> => {
    const { projectId, content } = get()
    if (!projectId) return true
    const seq = editSeq
    set({ status: 'saving' })
    try {
      await window.api.outlines.save(projectId, content)
      set({ status: seq === editSeq ? 'saved' : 'pending', error: null })
      return true
    } catch (err) {
      set({ status: 'error', error: err instanceof Error ? err.message : String(err) })
      return false
    }
  }

  return {
    projectId: null,
    content: '',
    revision: 0,
    loading: false,
    status: 'saved',
    error: null,
    view: initialView(),

    load: async (projectId) => {
      if (get().projectId === projectId && !get().loading) return
      if (!(await get().flush())) return
      set({ projectId, loading: true, content: '', error: null })
      try {
        const outline = await window.api.outlines.get(projectId)
        if (get().projectId !== projectId) return
        set((s) => ({
          content: outline?.content ?? '',
          revision: s.revision + 1,
          loading: false,
          status: 'saved'
        }))
      } catch (err) {
        set({ loading: false, error: err instanceof Error ? err.message : String(err) })
      }
    },

    setContent: (content) => {
      if (content === get().content || get().loading) return
      editSeq++
      set({ content, status: 'pending' })
      if (saveTimer) clearTimeout(saveTimer)
      saveTimer = setTimeout(() => {
        saveTimer = null
        void get().flush()
      }, SAVE_DEBOUNCE_MS)
    },

    replaceContent: (content) => {
      get().setContent(content)
      set((s) => ({ revision: s.revision + 1 }))
    },

    flush: async () => {
      if (saveTimer) {
        clearTimeout(saveTimer)
        saveTimer = null
      }
      if (inFlight) await inFlight
      if (get().status === 'saved') return true
      inFlight = write()
      try {
        return await inFlight
      } finally {
        inFlight = null
      }
    },

    discard: (projectId) => {
      if (get().projectId !== projectId) return
      if (saveTimer) clearTimeout(saveTimer)
      saveTimer = null
      set({ projectId: null, content: '', status: 'saved', error: null })
    },

    setView: (view) => {
      localStorage.setItem(VIEW_KEY, view)
      set({ view })
    }
  }
})
