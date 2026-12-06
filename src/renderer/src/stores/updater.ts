import { create } from 'zustand'
import type { UpdateState } from '../../../shared/updater'

const INITIAL_STATE: UpdateState = {
  status: 'idle',
  currentVersion: '',
  latestVersion: null,
  releaseNotes: null,
  forceUpdate: false,
  progress: null,
  error: null
}

interface UpdaterStore {
  state: UpdateState
  /** False until the main process has reported the state once. */
  loaded: boolean
  load(): Promise<void>
  check(): Promise<void>
  download(): Promise<void>
  install(): Promise<void>
}

/** The main process reports every outcome through the state, so failures are only logged here. */
async function run(action: () => Promise<unknown>): Promise<void> {
  try {
    await action()
  } catch (err) {
    console.error('[updater]', err)
  }
}

export const useUpdater = create<UpdaterStore>((set) => ({
  state: INITIAL_STATE,
  loaded: false,
  load: () =>
    run(async () => {
      set({ state: await window.api.updater.state(), loaded: true })
    }),
  check: () => run(() => window.api.updater.check()),
  download: () => run(() => window.api.updater.download()),
  install: () => run(() => window.api.updater.install())
}))
