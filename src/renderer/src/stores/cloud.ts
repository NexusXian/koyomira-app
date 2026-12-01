import { create } from 'zustand'
import type {
  CloudActionResult,
  CloudProfileInput,
  CloudRegisterInput,
  CloudStatus,
  CloudSyncResult,
  CloudUser
} from '../../../shared/cloud'
import { useSettings } from './settings'
import { useWorkspace } from './workspace'

const DEFAULT_STATUS: CloudStatus = {
  user: null,
  baseUrl: 'http://localhost:8080',
  syncing: false,
  lastSyncAt: null,
  message: null,
  error: null,
  conflicts: []
}

interface CloudState {
  status: CloudStatus
  busy: boolean
  error: string | null
  setStatus(status: CloudStatus): void
  load(): Promise<void>
  configure(baseUrl: string): Promise<boolean>
  login(account: string, password: string): Promise<boolean>
  register(input: Omit<CloudRegisterInput, 'baseUrl'>): Promise<boolean>
  registerCode(email: string): Promise<CloudActionResult>
  logout(): Promise<void>
  updateProfile(input: CloudProfileInput): Promise<boolean>
  sync(): Promise<CloudSyncResult>
  resolve(cloudId: string, resolution: 'cloud' | 'local'): Promise<CloudSyncResult>
  uploadSettings(): Promise<boolean>
  downloadSettings(): Promise<boolean>
}

/** The nickname, falling back to the username while no nickname is set. */
export function cloudName(user: CloudUser): string {
  return user.nickname || user.username
}

/** Reloads the open project after a pull replaced or removed it. */
function afterPull(result: CloudSyncResult): void {
  const active = useWorkspace.getState().activeProjectId
  if (active && result.pulledProjectIds.includes(active)) {
    window.location.reload()
    return
  }
  if (result.removed > 0) {
    void useWorkspace.getState().loadProjects()
  } else if (result.pulled > 0) {
    void useWorkspace.getState().loadProjects()
  }
}

export const useCloud = create<CloudState>((set, get) => ({
  status: DEFAULT_STATUS,
  busy: false,
  error: null,

  setStatus: (status) => set({ status }),

  load: async () => {
    try {
      set({ status: await window.api.cloud.status() })
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) })
    }
  },

  configure: async (baseUrl) => {
    try {
      const status = await window.api.cloud.configure({ baseUrl })
      set({ status, error: status.error })
      return !status.error
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) })
      return false
    }
  },

  login: async (account, password) => {
    set({ busy: true, error: null })
    try {
      const status = await window.api.cloud.login({
        baseUrl: get().status.baseUrl,
        account,
        password
      })
      set({ status, error: status.error })
      return Boolean(status.user)
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) })
      return false
    } finally {
      set({ busy: false })
    }
  },

  register: async (input) => {
    set({ busy: true, error: null })
    try {
      const status = await window.api.cloud.register({
        ...input,
        baseUrl: get().status.baseUrl
      })
      set({ status, error: status.error })
      return Boolean(status.user)
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) })
      return false
    } finally {
      set({ busy: false })
    }
  },

  registerCode: async (email) => {
    try {
      return await window.api.cloud.registerCode(email)
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  },

  logout: async () => {
    set({ busy: true, error: null })
    try {
      set({ status: await window.api.cloud.logout() })
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) })
    } finally {
      set({ busy: false })
    }
  },

  updateProfile: async (input) => {
    set({ busy: true, error: null })
    try {
      const status = await window.api.cloud.updateProfile(input)
      set({ status, error: status.error })
      return !status.error
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) })
      return false
    } finally {
      set({ busy: false })
    }
  },

  sync: async () => {
    set({ busy: true, error: null })
    try {
      await useWorkspace.getState().flush()
      const result = await window.api.cloud.sync()
      set({ error: result.error ?? null })
      if (result.ok) afterPull(result)
      await get().load()
      return result
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      set({ error: message })
      return {
        ok: false,
        error: message,
        pushed: 0,
        pulled: 0,
        removed: 0,
        conflicts: [],
        pulledProjectIds: []
      }
    } finally {
      set({ busy: false })
    }
  },

  resolve: async (cloudId, resolution) => {
    set({ busy: true, error: null })
    try {
      const result = await window.api.cloud.resolveConflict(cloudId, resolution)
      set({ error: result.error ?? null })
      if (result.ok) {
        if (resolution === 'cloud' && useWorkspace.getState().activeProjectId === cloudId) {
          window.location.reload()
          return result
        }
        afterPull(result)
      }
      await get().load()
      return result
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      set({ error: message })
      return {
        ok: false,
        error: message,
        pushed: 0,
        pulled: 0,
        removed: 0,
        conflicts: [],
        pulledProjectIds: []
      }
    } finally {
      set({ busy: false })
    }
  },

  uploadSettings: async () => {
    set({ busy: true, error: null })
    try {
      const result = await window.api.cloud.uploadSettings()
      if (!result.ok) set({ error: result.error ?? null })
      return result.ok
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) })
      return false
    } finally {
      set({ busy: false })
    }
  },

  downloadSettings: async () => {
    set({ busy: true, error: null })
    try {
      const result = await window.api.cloud.downloadSettings()
      if (!result.ok) {
        set({ error: result.error ?? null })
        return false
      }
      await useSettings.getState().load()
      return true
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) })
      return false
    } finally {
      set({ busy: false })
    }
  }
}))
