import { create } from 'zustand'
import type { DailyStat, ID, StatsOverview } from '../../../shared/types'
import { reportError } from './terms'
import { useWorkspace } from './workspace'

const TREND_DAYS = 30

interface StatsState {
  overview: StatsOverview | null
  /** The last TREND_DAYS days, oldest first. */
  daily: DailyStat[]
  loading: boolean
  error: string | null
  load(projectId: ID): Promise<void>
}

export const useStats = create<StatsState>((set) => ({
  overview: null,
  daily: [],
  loading: false,
  error: null,

  load: async (projectId) => {
    set({ loading: true, error: null })
    try {
      // Word counts come from the database, so pending edits are saved first.
      await useWorkspace.getState().flush()
      const [overview, daily] = await Promise.all([
        window.api.stats.overview(projectId),
        window.api.stats.daily(projectId, TREND_DAYS)
      ])
      if (useWorkspace.getState().activeProjectId === projectId) {
        set({ overview, daily, loading: false })
      }
    } catch (err) {
      set({ loading: false, error: err instanceof Error ? err.message : String(err) })
      reportError(err)
    }
  }
}))
