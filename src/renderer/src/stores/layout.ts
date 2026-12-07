import { useSyncExternalStore } from 'react'
import { create } from 'zustand'
import type { ID } from '../../../shared/types'

export type Side = 'left' | 'right' | 'assistant'
/** The columns the toolbar collapses; the AI chat column has its own open state. */
export type PanelSide = 'left' | 'right'
export type PanelKey = 'annotations' | 'characters' | 'variables' | 'snapshots' | 'snippets'

const PANEL_KEYS: readonly PanelKey[] = [
  'annotations',
  'characters',
  'variables',
  'snapshots',
  'snippets'
]

export const WIDTH_LIMITS: Record<Side, { min: number; max: number; initial: number }> = {
  left: { min: 200, max: 480, initial: 270 },
  right: { min: 220, max: 520, initial: 280 },
  assistant: { min: 220, max: 520, initial: 340 }
}

/** The editor column never gets narrower than this; the side panels give way instead. */
export const MAIN_MIN_WIDTH = 480

const STORAGE_KEY = 'koyomira.layout'

interface LayoutState {
  widths: Record<Side, number>
  collapsed: Record<PanelSide, boolean>
  /** The AI chat column is open. It shares the right-hand slot with the script panels. */
  assistantOpen: boolean
  /** Chapters whose scenes are hidden in the sidebar tree. */
  folded: ID[]
  /** Right-panel sections that are expanded; the rest show only their heading. */
  expanded: Record<PanelKey, boolean>
  /** Hides the sidebars and toolbar, keeping only the script. Not persisted. */
  focusMode: boolean
  setWidth(side: Side, width: number, max?: number): void
  resetWidth(side: Side): void
  toggleCollapsed(side: PanelSide): void
  setAssistantOpen(open: boolean): void
  /** Reveals the script panels, closing the AI chat that may be in their place. */
  showPanels(): void
  toggleFolded(id: ID): void
  toggleSection(id: PanelKey): void
  expandSection(id: PanelKey): void
  toggleFocusMode(): void
  setFocusMode(on: boolean): void
}

function clamp(side: Side, width: number, cap = Infinity): number {
  const { min, max } = WIDTH_LIMITS[side]
  return Math.round(Math.max(min, Math.min(max, cap, width)))
}

function load(): Pick<
  LayoutState,
  'widths' | 'collapsed' | 'folded' | 'expanded' | 'assistantOpen'
> {
  const widths: Record<Side, number> = {
    left: WIDTH_LIMITS.left.initial,
    right: WIDTH_LIMITS.right.initial,
    assistant: WIDTH_LIMITS.assistant.initial
  }
  const collapsed = { left: false, right: false }
  let assistantOpen = false
  const expanded = {
    annotations: true,
    characters: true,
    variables: true,
    snapshots: true,
    snippets: true
  }
  let folded: ID[] = []
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<
      Record<Side, unknown>
    > & {
      collapsed?: Partial<Record<PanelSide, unknown>>
      assistantOpen?: unknown
      folded?: unknown
      expanded?: Partial<Record<PanelKey, unknown>>
    }
    for (const side of ['left', 'right', 'assistant'] as const) {
      const width = saved[side]
      if (typeof width === 'number') widths[side] = clamp(side, width)
    }
    for (const side of ['left', 'right'] as const) {
      collapsed[side] = saved.collapsed?.[side] === true
    }
    assistantOpen = saved.assistantOpen === true
    for (const key of PANEL_KEYS) {
      const value = saved.expanded?.[key]
      if (typeof value === 'boolean') expanded[key] = value
    }
    folded = Array.isArray(saved.folded)
      ? saved.folded.filter((x): x is ID => typeof x === 'string')
      : []
  } catch {
    // Corrupt storage falls back to the defaults.
  }
  return { widths, collapsed, folded, expanded, assistantOpen }
}

export const useLayout = create<LayoutState>((set, get) => {
  const persist = (): void => {
    const { widths, collapsed, folded, expanded, assistantOpen } = get()
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...widths, collapsed, folded, expanded, assistantOpen })
    )
  }
  return {
    ...load(),
    focusMode: false,
    setWidth: (side, width, max) => {
      set((s) => ({ widths: { ...s.widths, [side]: clamp(side, width, max) } }))
      persist()
    },
    resetWidth: (side) => {
      set((s) => ({ widths: { ...s.widths, [side]: WIDTH_LIMITS[side].initial } }))
      persist()
    },
    toggleCollapsed: (side) => {
      set((s) => ({ collapsed: { ...s.collapsed, [side]: !s.collapsed[side] } }))
      persist()
    },
    setAssistantOpen: (open) => {
      if (get().assistantOpen === open) return
      set({ assistantOpen: open })
      persist()
    },
    showPanels: () => {
      set((s) => ({ collapsed: { ...s.collapsed, right: false }, assistantOpen: false }))
      persist()
    },
    toggleFolded: (id) => {
      set((s) => ({
        folded: s.folded.includes(id) ? s.folded.filter((x) => x !== id) : [...s.folded, id]
      }))
      persist()
    },
    toggleSection: (id) => {
      set((s) => ({ expanded: { ...s.expanded, [id]: !s.expanded[id] } }))
      persist()
    },
    expandSection: (id) => {
      if (get().expanded[id]) return
      set((s) => ({ expanded: { ...s.expanded, [id]: true } }))
      persist()
    },
    toggleFocusMode: () => set((s) => ({ focusMode: !s.focusMode })),
    setFocusMode: (on) => set({ focusMode: on })
  }
})

/** Shrinks the visible panels (right first, then left) so the editor keeps MAIN_MIN_WIDTH. */
export function fitWidths(
  widths: Record<Side, number>,
  viewport: number,
  visible: Record<PanelSide, boolean>
): Record<Side, number> {
  let { left, right } = widths
  let overflow = (visible.left ? left : 0) + (visible.right ? right : 0) + MAIN_MIN_WIDTH - viewport
  if (overflow > 0 && visible.right) {
    const cut = Math.min(overflow, right - WIDTH_LIMITS.right.min)
    right -= cut
    overflow -= cut
  }
  if (overflow > 0 && visible.left) left -= Math.min(overflow, left - WIDTH_LIMITS.left.min)
  return { left, right, assistant: widths.assistant }
}

const subscribeResize = (onChange: () => void): (() => void) => {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

export function useViewportWidth(): number {
  return useSyncExternalStore(subscribeResize, () => window.innerWidth)
}
