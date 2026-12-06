import { createHash } from 'crypto'
import { BrowserWindow } from 'electron'
import { IPC } from '../../shared/api'
import type {
  CloudActionResult,
  CloudConflict,
  CloudProfileInput,
  CloudRegisterInput,
  CloudSettingsResult,
  CloudStatus,
  CloudSyncResult
} from '../../shared/cloud'
import { exportProject, importProjectInto } from '../services/projectFile.service'
import { listProjects, removeProject } from '../services/project.service'
import { getSettings, updateSettings } from '../settings'
import { isTeamProject } from '../team/state'
import * as client from './client'
import {
  getCloudByLocal,
  listCloudProjects,
  removeCloudProject,
  saveCloudProject,
  type CloudProjectRow
} from './state'
import { clearSession, getLastSyncAt, getUser, setLastSyncAt } from './store'

let syncing = false
let error: string | null = null
let conflicts: CloudConflict[] = []

function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable)
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(value).sort()) {
      out[key] = stable((value as Record<string, unknown>)[key])
    }
    return out
  }
  return value
}

/** A content hash that ignores the export timestamp and object key order. */
export function projectHash(json: string): string {
  const document = JSON.parse(json) as Record<string, unknown>
  delete document.exportedAt
  return createHash('sha256')
    .update(JSON.stringify(stable(document)))
    .digest('hex')
}

function conflictFor(
  cloudId: string,
  row: CloudProjectRow | null,
  title: string,
  kind: CloudConflict['kind'],
  serverRevision: number
): CloudConflict {
  return {
    cloudId,
    localId: row?.local_id ?? null,
    title,
    kind,
    serverRevision,
    localRevision: row?.revision ?? 0
  }
}

function addConflict(list: CloudConflict[], conflict: CloudConflict): void {
  if (list.some((item) => item.cloudId === conflict.cloudId)) return
  list.push(conflict)
}

export function getCloudStatus(): CloudStatus {
  const user = getUser()
  if (user && !client.hasSession()) clearSession()
  return {
    user: user && client.hasSession() ? user : null,
    syncing,
    lastSyncAt: getLastSyncAt(),
    message: null,
    error,
    conflicts
  }
}

export function emitCloudStatus(): void {
  const status = getCloudStatus()
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(IPC.cloudEvent, status)
  }
}

/** Validates the persisted session on launch and clears it when it has expired. */
export async function restoreCloudSession(): Promise<void> {
  if (!getUser()) return
  await client.restoreSession()
  emitCloudStatus()
}

export async function cloudLogin(input: {
  account: string
  password: string
}): Promise<CloudStatus> {
  error = null
  conflicts = []
  try {
    await client.login(input)
  } catch (err) {
    error = err instanceof Error ? err.message : 'Login failed'
  }
  emitCloudStatus()
  return getCloudStatus()
}

export async function cloudLogout(): Promise<CloudStatus> {
  await client.logout()
  error = null
  conflicts = []
  emitCloudStatus()
  return getCloudStatus()
}

export async function cloudRegister(input: CloudRegisterInput): Promise<CloudStatus> {
  error = null
  conflicts = []
  try {
    await client.register(input)
    await client.login({
      account: input.username,
      password: input.password
    })
  } catch (err) {
    error = err instanceof Error ? err.message : 'Registration failed'
  }
  emitCloudStatus()
  return getCloudStatus()
}

export async function cloudRegisterCode(email: string): Promise<CloudActionResult> {
  try {
    await client.requestRegisterCode(email)
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not send code' }
  }
}

export async function cloudUpdateProfile(input: CloudProfileInput): Promise<CloudStatus> {
  error = null
  try {
    await client.updateProfile(input)
  } catch (err) {
    error = err instanceof Error ? err.message : 'Profile update failed'
  }
  emitCloudStatus()
  return getCloudStatus()
}

/** Feeds a local deletion into the next sync. */
export function noteLocalProjectDeleted(projectId: string): void {
  const row = getCloudByLocal(projectId)
  if (row) saveCloudProject({ ...row, deleted: 1, hash: '', synced_at: Date.now() })
}

function emptyResult(): CloudSyncResult {
  return {
    ok: false,
    pushed: 0,
    pulled: 0,
    removed: 0,
    conflicts: [],
    pulledProjectIds: []
  }
}

async function pullProject(cloudId: string, result: CloudSyncResult): Promise<void> {
  const data = await client.pull(cloudId)
  importProjectInto(cloudId, JSON.stringify(data.document))
  saveCloudProject({
    cloud_id: cloudId,
    local_id: cloudId,
    revision: data.revision,
    hash: projectHash(exportProject(cloudId)),
    synced_at: Date.now(),
    deleted: 0
  })
  result.pulled += 1
  result.pulledProjectIds.push(cloudId)
}

async function pushProject(
  cloudId: string,
  row: CloudProjectRow,
  result: CloudSyncResult
): Promise<void> {
  const json = exportProject(cloudId)
  const hash = projectHash(json)
  try {
    const state = await client.push(cloudId, row.revision, JSON.parse(json))
    saveCloudProject({
      cloud_id: cloudId,
      local_id: cloudId,
      revision: state.revision,
      hash,
      synced_at: Date.now(),
      deleted: 0
    })
    result.pushed += 1
  } catch (err) {
    if (err instanceof client.CloudError && err.status === 409) {
      addConflict(result.conflicts, {
        cloudId,
        localId: cloudId,
        title: getProjectTitle(cloudId),
        kind: 'bothChanged',
        serverRevision: conflictRevision(err.data),
        localRevision: row.revision
      })
      return
    }
    throw err
  }
}

function conflictRevision(data: unknown): number {
  if (!data || typeof data !== 'object') return 0
  const revision = (data as { revision?: unknown }).revision
  return typeof revision === 'number' ? revision : 0
}

function getProjectTitle(projectId: string): string {
  return listProjects().find((project) => project.id === projectId)?.title ?? projectId
}

async function pushDeletion(row: CloudProjectRow, result: CloudSyncResult): Promise<void> {
  try {
    await client.remove(row.cloud_id)
    removeCloudProject(row.cloud_id)
    result.removed += 1
  } catch (err) {
    if (err instanceof client.CloudError && err.status === 404) {
      removeCloudProject(row.cloud_id)
      return
    }
    if (err instanceof client.CloudError && err.status === 409) {
      await client.remove(row.cloud_id)
      removeCloudProject(row.cloud_id)
      result.removed += 1
      return
    }
    throw err
  }
}

export async function cloudSync(): Promise<CloudSyncResult> {
  const result = emptyResult()
  if (!getUser()) {
    result.error = 'Please sign in first.'
    return result
  }
  if (syncing) {
    result.error = 'A sync is already running.'
    return result
  }

  syncing = true
  error = null
  conflicts = []
  emitCloudStatus()

  try {
    const manifest = await client.manifest()
    const serverById = new Map(manifest.map((project) => [project.project_id, project]))
    // Team projects sync through the team API; a personal cloud copy of one is left alone.
    const localProjects = listProjects().filter((project) => !isTeamProject(project.id))
    const localIds = new Set(localProjects.map((project) => project.id))
    const rows = listCloudProjects()
    const byCloud = new Map(rows.map((row) => [row.cloud_id, row]))

    for (const row of rows) {
      if (row.deleted) await pushDeletion(row, result)
    }

    for (const server of manifest) {
      if (isTeamProject(server.project_id)) continue
      const row = byCloud.get(server.project_id) ?? null
      if (server.deleted_at) {
        if (localIds.has(server.project_id)) {
          addConflict(
            result.conflicts,
            conflictFor(server.project_id, row, server.title, 'serverDeleted', server.revision)
          )
        } else if (row) {
          removeCloudProject(server.project_id)
        }
        continue
      }
      if (row?.deleted) continue

      const local = localIds.has(server.project_id)
      if (!local) {
        await pullProject(server.project_id, result)
        continue
      }
      if (!row) {
        addConflict(
          result.conflicts,
          conflictFor(server.project_id, null, server.title, 'bothChanged', server.revision)
        )
        continue
      }
      if (server.revision > row.revision) {
        const localHash = projectHash(exportProject(server.project_id))
        if (localHash !== row.hash) {
          addConflict(
            result.conflicts,
            conflictFor(server.project_id, row, server.title, 'bothChanged', server.revision)
          )
        } else {
          await pullProject(server.project_id, result)
        }
      }
    }

    const refreshedRows = new Map(listCloudProjects().map((row) => [row.cloud_id, row]))
    for (const project of localProjects) {
      let row = refreshedRows.get(project.id) ?? null
      const server = serverById.get(project.id)
      if (server?.deleted_at) continue
      if (row?.deleted) continue
      if (server && row && server.revision > row.revision) continue
      if (server && !row) continue

      const hash = projectHash(exportProject(project.id))
      if (server && row && row.revision === server.revision && row.hash === hash) continue
      if (!server && row && row.revision > 0 && row.hash === hash) {
        removeCloudProject(project.id)
        row = null
      }
      await pushProject(
        project.id,
        row ?? {
          cloud_id: project.id,
          local_id: project.id,
          revision: 0,
          hash: '',
          synced_at: 0,
          deleted: 0
        },
        result
      )
    }

    conflicts = result.conflicts
    setLastSyncAt(Date.now())
    result.ok = true
    return result
  } catch (err) {
    const text = err instanceof Error ? err.message : 'Cloud sync failed'
    error = text
    conflicts = result.conflicts
    result.error = text
    return result
  } finally {
    syncing = false
    emitCloudStatus()
  }
}

export async function resolveCloudConflict(
  cloudId: string,
  resolution: 'cloud' | 'local'
): Promise<CloudSyncResult> {
  const result = emptyResult()
  if (syncing) {
    result.error = 'A sync is already running.'
    return result
  }
  syncing = true
  emitCloudStatus()
  try {
    if (isTeamProject(cloudId)) throw new Error('Team projects sync through their team')
    const manifest = await client.manifest()
    const server = manifest.find((project) => project.project_id === cloudId)
    if (resolution === 'cloud') {
      if (!server || server.deleted_at) {
        removeProject(cloudId)
        if (server) {
          saveCloudProject({
            cloud_id: cloudId,
            local_id: null,
            revision: server.revision,
            hash: '',
            synced_at: Date.now(),
            deleted: 1
          })
        } else {
          removeCloudProject(cloudId)
        }
        result.removed += 1
      } else {
        await pullProject(cloudId, result)
      }
    } else {
      const document = JSON.parse(exportProject(cloudId))
      const state = await client.push(cloudId, server?.revision ?? 0, document)
      saveCloudProject({
        cloud_id: cloudId,
        local_id: cloudId,
        revision: state.revision,
        hash: projectHash(exportProject(cloudId)),
        synced_at: Date.now(),
        deleted: 0
      })
      result.pushed += 1
    }
    conflicts = conflicts.filter((item) => item.cloudId !== cloudId)
    result.conflicts = conflicts
    setLastSyncAt(Date.now())
    result.ok = true
    return result
  } catch (err) {
    const text = err instanceof Error ? err.message : 'Cloud sync failed'
    error = text
    result.error = text
    return result
  } finally {
    syncing = false
    emitCloudStatus()
  }
}

export async function uploadCloudSettings(): Promise<CloudSettingsResult> {
  try {
    const shared: Record<string, unknown> = { ...getSettings() }
    delete shared.onboarding
    await client.saveSettings(shared)
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Upload failed' }
  }
}

export async function downloadCloudSettings(): Promise<CloudSettingsResult> {
  try {
    const document = await client.fetchSettings()
    if (document) updateSettings(document.settings)
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Download failed' }
  }
}
