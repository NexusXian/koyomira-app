import { create } from 'zustand'
import type { ID } from '../../../shared/types'

export interface Caret {
  lineId: ID | null
  /** Selection start in the line's textarea. */
  offset: number
  /** Scroll position of the editor. */
  scroll: number
}

const STORAGE_KEY = 'koyomira.caret'

function load(): Record<ID, Caret> {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as unknown
    return typeof saved === 'object' && saved ? (saved as Record<ID, Caret>) : {}
  } catch {
    return {}
  }
}

interface CaretState {
  positions: Record<ID, Caret>
  /** Line last focused in the editor; snippets insert after it. */
  activeLineId: ID | null
  save(chapterId: ID, caret: Partial<Caret>): void
  get(chapterId: ID): Caret | undefined
  setActiveLine(lineId: ID | null): void
}

export const useCaret = create<CaretState>((set, get) => {
  const persist = (positions: Record<ID, Caret>): void => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(positions))
  }
  return {
    positions: load(),
    activeLineId: null,
    save: (chapterId, caret) => {
      const current = get().positions[chapterId] ?? { lineId: null, offset: 0, scroll: 0 }
      const next = { ...current, ...caret }
      const positions = { ...get().positions, [chapterId]: next }
      set({ positions })
      persist(positions)
    },
    get: (chapterId) => get().positions[chapterId],
    setActiveLine: (lineId) => set({ activeLineId: lineId })
  }
})
