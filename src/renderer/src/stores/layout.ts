import { useSyncExternalStore } from 'react'
import { create } from 'zustand'

export type Side = 'left' | 'right'

export const WIDTH_LIMITS: Record<Side, { min: number; max: number; initial: number }> = {
  left: { min: 200, max: 480, initial: 270 },
  right: { min: 220, max: 520, initial: 280 }
}

/** The editor column never gets narrower than this; the side panels give way instead. */
export const MAIN_MIN_WIDTH = 480

const STORAGE_KEY = 'koyomira.layout'

interface LayoutState {
  widths: Record<Side, number>
  setWidth(side: Side, width: number, max?: number): void
  resetWidth(side: Side): void
}

function clamp(side: Side, width: number, cap = Infinity): number {
  const { min, max } = WIDTH_LIMITS[side]
  return Math.round(Math.max(min, Math.min(max, cap, width)))
}

function load(): Record<Side, number> {
  const fallback = { left: WIDTH_LIMITS.left.initial, right: WIDTH_LIMITS.right.initial }
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<
      Record<Side, unknown>
    >
    return {
      left: typeof saved.left === 'number' ? clamp('left', saved.left) : fallback.left,
      right: typeof saved.right === 'number' ? clamp('right', saved.right) : fallback.right
    }
  } catch {
    return fallback
  }
}

export const useLayout = create<LayoutState>((set, get) => {
  const persist = (): void => localStorage.setItem(STORAGE_KEY, JSON.stringify(get().widths))
  return {
    widths: load(),
    setWidth: (side, width, max) => {
      set((s) => ({ widths: { ...s.widths, [side]: clamp(side, width, max) } }))
      persist()
    },
    resetWidth: (side) => {
      set((s) => ({ widths: { ...s.widths, [side]: WIDTH_LIMITS[side].initial } }))
      persist()
    }
  }
})

/** Shrinks the panels (right first, then left) so the editor keeps MAIN_MIN_WIDTH. */
export function fitWidths(
  widths: Record<Side, number>,
  viewport: number,
  rightVisible: boolean
): Record<Side, number> {
  let { left, right } = widths
  let overflow = left + (rightVisible ? right : 0) + MAIN_MIN_WIDTH - viewport
  if (overflow > 0 && rightVisible) {
    const cut = Math.min(overflow, right - WIDTH_LIMITS.right.min)
    right -= cut
    overflow -= cut
  }
  if (overflow > 0) left -= Math.min(overflow, left - WIDTH_LIMITS.left.min)
  return { left, right }
}

const subscribeResize = (onChange: () => void): (() => void) => {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

export function useViewportWidth(): number {
  return useSyncExternalStore(subscribeResize, () => window.innerWidth)
}
