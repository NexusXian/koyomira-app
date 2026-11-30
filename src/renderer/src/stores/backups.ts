import { create } from 'zustand'
import type { BackupInfo, BackupStatus } from '../../../shared/api'
import { useOutline } from './outline'
import { t } from './settings'
import { useWorkspace } from './workspace'

const EMPTY_STATUS: BackupStatus = { total: 0, totalSize: 0, lastBackupAt: null, busy: false }

interface BackupState {
  backups: BackupInfo[]
  status: BackupStatus
  loading: boolean
  working: boolean
  /** Name of the backup being restored, if any. */
  restoring: string | null
  error: string | null
  load(): Promise<void>
  create(): Promise<void>
  remove(name: string): Promise<void>
  removeMany(names: string[]): Promise<void>
  restore(name: string): Promise<void>
  openFolder(): Promise<void>
}

export const useBackups = create<BackupState>((set, get) => ({
  backups: [],
  status: EMPTY_STATUS,
  loading: false,
  working: false,
  restoring: null,
  error: null,

  load: async () => {
    set({ loading: true })
    try {
      const [backups, status] = await Promise.all([
        window.api.backups.list(),
        window.api.backups.status()
      ])
      set({ backups, status, loading: false, error: null })
    } catch (err) {
      console.error('[backups]', err)
      set({ loading: false, error: t('backup.loadFailed') })
    }
  },

  create: async () => {
    set({ working: true, error: null })
    try {
      await window.api.backups.create()
      await get().load()
    } catch (err) {
      console.error('[backups]', err)
      set({ error: t('backup.createFailed') })
    } finally {
      set({ working: false })
    }
  },

  remove: async (name) => get().removeMany([name]),

  removeMany: async (names) => {
    set({ working: true, error: null })
    try {
      await window.api.backups.removeMany(names)
      await get().load()
    } catch (err) {
      console.error('[backups]', err)
      set({ error: t('backup.deleteFailed') })
    } finally {
      set({ working: false })
    }
  },

  restore: async (name) => {
    set({ restoring: name, error: null })
    const [lines, outline] = await Promise.all([
      useWorkspace.getState().flush(),
      useOutline.getState().flush()
    ])
    if (!lines || !outline) {
      set({ restoring: null, error: t('backup.saveFailed') })
      return
    }
    try {
      await window.api.backups.restore(name)
    } catch (err) {
      console.error('[backups]', err)
      set({ restoring: null, error: t('backup.restoreFailed') })
    }
  },

  openFolder: async () => {
    set({ error: null })
    try {
      await window.api.backups.openFolder()
    } catch (err) {
      console.error('[backups]', err)
      set({ error: t('backup.openFailed') })
    }
  }
}))
