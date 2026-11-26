import { create } from 'zustand'
import type { HistoryAction, HistoryEntry, ID, ScriptLineDraft } from '../../../shared/types'
import { useWorkspace } from './workspace'

export interface LineHistoryEntry extends HistoryEntry {
  before: ScriptLineDraft[]
  after: ScriptLineDraft[]
  /** Line to focus after an undo or redo. */
  lineId: ID | null
  /** Consecutive edits sharing a key merge into one entry. */
  key: string | null
}

/** How a `setLines` call should be remembered. */
export interface LineChange {
  action?: HistoryAction
  lineId?: ID
  key?: string
  /** false changes the lines without recording them (undo, redo, reload). */
  record?: boolean
}

interface ChapterHistory {
  undo: LineHistoryEntry[]
  redo: LineHistoryEntry[]
}

interface HistoryState {
  /** Scene whose stacks the counts describe. */
  chapterId: ID | null
  undoCount: number
  redoCount: number
  limit: number
  setChapter(chapterId: ID | null): void
  /** Drops every scene's history; called when the project changes. */
  clear(): void
  /** Forgets the history of scenes that no longer exist or changed outside the editor. */
  drop(chapterIds: Iterable<ID>): void
  record(change: Omit<LineHistoryEntry, 'id' | 'timestamp'>): void
  undo(): void
  redo(): void
}

// Typing pauses shorter than this continue the previous entry.
const COALESCE_MS = 1000
// Scenes that are not open keep their stacks, so coming back to a scene keeps its undo history.
const stacks = new Map<ID, ChapterHistory>()

export const useHistory = create<HistoryState>((set, get) => {
  const sync = (): void => {
    const h = get().chapterId ? stacks.get(get().chapterId!) : undefined
    set({ undoCount: h?.undo.length ?? 0, redoCount: h?.redo.length ?? 0 })
  }
  const apply = (entry: LineHistoryEntry, lines: ScriptLineDraft[]): void => {
    useWorkspace.getState().setLines(lines, { record: false })
    useWorkspace.getState().requestFocusLine(entry.lineId)
    void useWorkspace.getState().flush()
  }
  return {
    chapterId: null,
    undoCount: 0,
    redoCount: 0,
    limit: 200,

    setChapter: (chapterId) => {
      set({ chapterId })
      sync()
    },

    clear: () => {
      stacks.clear()
      sync()
    },

    drop: (chapterIds) => {
      for (const id of chapterIds) stacks.delete(id)
      sync()
    },

    record: (change) => {
      const { chapterId, limit } = get()
      if (!chapterId) return
      let h = stacks.get(chapterId)
      if (!h) {
        h = { undo: [], redo: [] }
        stacks.set(chapterId, h)
      }
      const now = Date.now()
      const top = h.undo[h.undo.length - 1]
      if (
        change.action === 'edit' &&
        change.key &&
        top?.action === 'edit' &&
        top.key === change.key &&
        now - top.timestamp < COALESCE_MS
      ) {
        top.after = change.after
        top.timestamp = now
        top.lineId = change.lineId
      } else {
        h.undo.push({ ...change, id: crypto.randomUUID(), timestamp: now })
        if (h.undo.length > limit) h.undo.splice(0, h.undo.length - limit)
      }
      h.redo = []
      set({ undoCount: h.undo.length, redoCount: 0 })
    },

    undo: () => {
      const h = get().chapterId ? stacks.get(get().chapterId!) : undefined
      const entry = h?.undo.pop()
      if (!h || !entry) return
      h.redo.push(entry)
      apply(entry, entry.before)
      set({ undoCount: h.undo.length, redoCount: h.redo.length })
    },

    redo: () => {
      const h = get().chapterId ? stacks.get(get().chapterId!) : undefined
      const entry = h?.redo.pop()
      if (!h || !entry) return
      h.undo.push(entry)
      apply(entry, entry.after)
      set({ undoCount: h.undo.length, redoCount: h.redo.length })
    }
  }
})
