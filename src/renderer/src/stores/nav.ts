import { create } from 'zustand'

export type Page =
  | 'script'
  | 'team'
  | 'account'
  | 'login'
  | 'ai'
  | 'outline'
  | 'flow'
  | 'board'
  | 'lint'
  | 'terms'
  | 'threads'
  | 'timeline'
  | 'stats'
  | 'settings'

/** The page shown in the workspace; kept in a store so any component can navigate. */
export const useNav = create<{
  page: Page
  setPage(page: Page | ((current: Page) => Page)): void
}>((set, get) => ({
  page: 'script',
  setPage: (page) => set({ page: typeof page === 'function' ? page(get().page) : page })
}))
