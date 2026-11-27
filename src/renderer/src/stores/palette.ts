import { create } from 'zustand'

interface PaletteState {
  open: boolean
  /** Bumps on every open so the palette remounts with a fresh query. */
  session: number
  show(open: boolean): void
}

export const usePalette = create<PaletteState>((set) => ({
  open: false,
  session: 0,
  show: (open) => set((s) => ({ open, session: open ? s.session + 1 : s.session }))
}))
