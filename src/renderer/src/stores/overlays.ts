import { create } from 'zustand'

interface OverlaysState {
  exportOpen: boolean
  branchOpen: boolean
  joinOpen: boolean
  setExportOpen(open: boolean): void
  setBranchOpen(open: boolean): void
  setJoinOpen(open: boolean): void
}

/** App-wide dialogs, kept here so the tutorials can open them before highlighting. */
export const useOverlays = create<OverlaysState>((set) => ({
  exportOpen: false,
  branchOpen: false,
  joinOpen: false,
  setExportOpen: (open) => set({ exportOpen: open }),
  setBranchOpen: (open) => set({ branchOpen: open }),
  setJoinOpen: (open) => set({ joinOpen: open })
}))
