import { randomUUID } from 'crypto'
import { BrowserWindow } from 'electron'
import { IPC } from '../../shared/api'
import type {
  Team,
  TeamConflict,
  TeamLocalProject,
  TeamLocalState,
  TeamProject,
  TeamShareInput,
  TeamSyncResult
} from '../../shared/team'
import { translate } from '../../shared/messages'
import { CloudError, hasSession } from '../cloud/client'
import { noteLocalProjectDeleted } from '../cloud/sync'
import { projectHash } from '../cloud/sync'
import { getBaseUrl, getUser } from '../cloud/store'
import { exportProject, importProject, importProjectInto } from '../services/projectFile.service'
import { getProject, listProjects, removeProject, updateProject } from '../services/project.service'
import { getSettings } from '../settings'
import * as client from './client'
import {
  getTeamProject,
  listTeamProjects,
  removeTeamProject,
  saveTeamProject,
  type TeamProjectRow
} from './state'

let syncing = false
let lastSyncAt: number | null = null
let error: string | null = null
let conflicts: TeamConflict[] = []

const SIGN_IN_REQUIRED = 'Sign in to use teams'

function emptyResult(): TeamSyncResult {
  return {
    ok: false,
    pushed: 0,
    pulled: 0,
    conflicts: [],
    detachedProjectIds: [],
    reloadedProjectIds: []
  }
}

function message(err: unknown): string {
  return err instanceof Error ? err.message : 'Team sync failed'
}

function conflictRevision(data: unknown): number {
  if (!data || typeof data !== 'object') return 0
  const revision = (data as { revision?: unknown }).revision
  return typeof revision === 'number' ? revision : 0
}

function addConflict(list: TeamConflict[], conflict: TeamConflict): void {
  if (list.some((item) => item.projectId === conflict.projectId)) return
  list.push(conflict)
}

function projectTitle(projectId: string): string {
  return listProjects().find((project) => project.id === projectId)?.title ?? projectId
}

export function getTeamLocalState(): TeamLocalState {
  return { syncing, lastSyncAt, error, conflicts }
}

export function emitTeamState(): void {
  const state = getTeamLocalState()
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(IPC.teamEvent, state)
  }
}

/** Throws when there is no signed-in user for the configured server. */
function requireUser(): void {
  if (!getUser() || !hasSession()) throw new Error(SIGN_IN_REQUIRED)
}

function rowFor(
  project: { id: string; workspaceId: string; permissions: TeamProject['permissions'] },
  fields: Partial<TeamProjectRow> = {}
): TeamProjectRow {
  return {
    project_id: project.id,
    workspace_id: project.workspaceId,
    server_url: getBaseUrl(),
    revision: 0,
    hash: '',
    synced_at: Date.now(),
    removed: 0,
    writable: project.permissions.includes('project.update') ? 1 : 0,
    ...fields
  }
}

/** Replaces the local copy with the server's document and records the revision it is based on. */
async function pullProject(project: TeamProject, result: TeamSyncResult): Promise<void> {
  const data = await client.pullDocument(project.id)
  importProjectInto(project.id, JSON.stringify(data.document))
  saveTeamProject(
    rowFor(project, { revision: data.revision, hash: projectHash(exportProject(project.id)) })
  )
  result.pulled += 1
  result.reloadedProjectIds.push(project.id)
}

async function pushProject(
  projectId: string,
  row: TeamProjectRow,
  result: TeamSyncResult
): Promise<void> {
  const json = exportProject(projectId)
  const hash = projectHash(json)
  try {
    const server = await client.pushDocument(projectId, row.revision, JSON.parse(json))
    saveTeamProject({ ...row, revision: server.revision, hash, synced_at: Date.now() })
    result.pushed += 1
  } catch (err) {
    if (err instanceof CloudError && err.status === 409) {
      addConflict(result.conflicts, {
        projectId,
        title: projectTitle(projectId),
        kind: 'bothChanged',
        serverRevision: conflictRevision(err.data),
        localRevision: row.revision,
        updatedBy: client.conflictEditor(err.data),
        serverUpdatedAt: client.conflictUpdatedAt(err.data)
      })
      return
    }
    if (err instanceof CloudError && err.status === 403) {
      addConflict(result.conflicts, {
        projectId,
        title: projectTitle(projectId),
        kind: 'readOnly',
        serverRevision: row.revision,
        localRevision: row.revision,
        updatedBy: null,
        serverUpdatedAt: null
      })
      return
    }
    if (err instanceof CloudError && err.status === 404) {
      detach(projectId, result)
      return
    }
    throw err
  }
}

/** Unlinks the project from its team; the local project stays as a personal project. */
function detach(projectId: string, result: TeamSyncResult): void {
  removeTeamProject(projectId)
  result.detachedProjectIds.push(projectId)
}

/**
 * Brings every team project of the signed-in user's teams in line with the server: pulls
 * what changed elsewhere, uploads local changes that are still based on the server's
 * revision, and reports the rest as conflicts. Projects the user no longer has access to
 * become personal copies.
 */
export async function teamSync(): Promise<TeamSyncResult> {
  const result = emptyResult()
  if (!getUser() || !hasSession()) {
    result.error = SIGN_IN_REQUIRED
    return result
  }
  if (syncing) {
    result.error = 'A team sync is already running'
    return result
  }

  syncing = true
  error = null
  conflicts = []
  emitTeamState()
  try {
    const serverUrl = getBaseUrl()
    const rows = listTeamProjects().filter((row) => row.server_url === serverUrl)
    const byProject = new Map(rows.map((row) => [row.project_id, row]))
    const localIds = new Set(listProjects().map((project) => project.id))
    const listed = new Set<string>()

    const workspaces = await client.listWorkspaces()
    for (const workspace of workspaces) {
      const projects = await client.listProjects(workspace.id)
      for (const project of projects) {
        listed.add(project.id)
        const row = byProject.get(project.id) ?? null
        if (project.deletedAt) {
          if (row) detach(project.id, result)
          continue
        }
        if (row?.removed) continue
        if (!localIds.has(project.id)) {
          // No local copy: a leftover row goes, and only readable projects come down.
          if (row) removeTeamProject(project.id)
          if (!project.permissions.includes('project.read')) continue
          await pullProject(project, result)
          continue
        }
        // A local project with the team project's id but no link keeps its edits; the
        // revision check below then surfaces how it differs.
        const current = row ?? rowFor(project)
        saveTeamProject({ ...current, writable: rowFor(project).writable })
        if (project.revision > current.revision) {
          if (projectHash(exportProject(project.id)) !== current.hash) {
            addConflict(result.conflicts, {
              projectId: project.id,
              title: project.title,
              kind: 'bothChanged',
              serverRevision: project.revision,
              localRevision: current.revision,
              updatedBy: project.updatedBy,
              serverUpdatedAt: project.updatedAt
            })
          } else {
            await pullProject(project, result)
          }
        } else if (project.revision === current.revision) {
          const hash = projectHash(exportProject(project.id))
          if (hash === current.hash) {
            saveTeamProject({ ...current, synced_at: Date.now() })
          } else if (project.permissions.includes('project.update')) {
            await pushProject(project.id, current, result)
          } else {
            addConflict(result.conflicts, {
              projectId: project.id,
              title: project.title,
              kind: 'readOnly',
              serverRevision: project.revision,
              localRevision: current.revision,
              updatedBy: null,
              serverUpdatedAt: null
            })
          }
        }
      }
    }

    // Every list was fetched, so a row whose project is no longer named belongs to a team
    // the user left or was removed from, or to a project that is gone.
    for (const row of rows) {
      if (listed.has(row.project_id) || row.removed) continue
      detach(row.project_id, result)
    }

    lastSyncAt = Date.now()
    conflicts = result.conflicts
    result.ok = true
    return result
  } catch (err) {
    error = message(err)
    result.error = error
    conflicts = result.conflicts
    return result
  } finally {
    syncing = false
    emitTeamState()
  }
}

/** Shares a local project with the team, or creates an empty project on the server and pulls it. */
export async function teamShareProject(
  workspaceId: string,
  input: TeamShareInput
): Promise<TeamProject> {
  requireUser()
  if (input.projectId) {
    if (getTeamProject(input.projectId))
      throw new Error('This project is already shared with a team')
    const project = getProject(input.projectId)
    const created = await client.createProject(workspaceId, {
      projectId: input.projectId,
      description: project.description ?? '',
      document: JSON.parse(exportProject(input.projectId))
    })
    saveTeamProject(
      rowFor(created, { revision: created.revision, hash: projectHash(exportProject(created.id)) })
    )
    return created
  }

  const title = input.title?.trim() || 'Untitled'
  const projectId = randomUUID()
  const created = await client.createProject(workspaceId, {
    projectId,
    document: emptyProjectDocument(title)
  })
  const result = emptyResult()
  await pullProject(created, result)
  return created
}

/** Mirrors exportProject for a project that has nothing in it yet. */
function emptyProjectDocument(title: string): Record<string, unknown> {
  return {
    format: 'koyomira-project',
    version: 7,
    exportedAt: Date.now(),
    project: {
      title,
      subtitle: undefined,
      description: undefined,
      targetWords: null,
      dailyGoal: null
    },
    characters: [],
    variables: [],
    chapters: [],
    lines: {},
    terms: [],
    plotThreads: [],
    annotations: [],
    outline: null
  }
}

/** Deletes the project for the whole team, together with the local copy. */
export async function teamRemoveProject(projectId: string): Promise<void> {
  requireUser()
  const row = getTeamProject(projectId)
  if (!row) throw new Error('This project is not shared with a team')
  await client.deleteProject(projectId)
  removeTeamProject(projectId)
  // A personal cloud copy from before the project was shared would otherwise come back.
  noteLocalProjectDeleted(projectId)
  removeProject(projectId)
}

/** Removes the local copy of a team project; the team copy is untouched. */
export function teamForgetProject(projectId: string): void {
  const row = getTeamProject(projectId)
  if (!row) return
  if (listProjects().some((project) => project.id === projectId)) removeProject(projectId)
  saveTeamProject({ ...row, removed: 1, hash: '', revision: 0, synced_at: Date.now() })
}

/** Downloads a project again after it was removed locally. */
export async function teamDownloadProject(projectId: string): Promise<TeamSyncResult> {
  const result = emptyResult()
  requireUser()
  const project = await client.getProject(projectId)
  if (project.deletedAt) throw new Error('This team project was deleted')
  if (listProjects().some((p) => p.id === projectId)) {
    throw new Error('A project with this id already exists on this device')
  }
  removeTeamProject(projectId)
  await pullProject(project, result)
  result.ok = true
  return result
}

/**
 * Settles a conflict with the server version. With 'copy', the local version is first kept
 * as a separate personal project so no writing is lost.
 */
export async function teamResolveConflict(
  projectId: string,
  resolution: 'server' | 'copy'
): Promise<TeamSyncResult> {
  const result = emptyResult()
  if (syncing) {
    result.error = 'A team sync is already running'
    return result
  }
  requireUser()
  const project = await client.getProject(projectId)
  if (project.deletedAt) {
    detach(projectId, result)
    result.ok = true
    return result
  }
  if (resolution === 'copy') {
    const copy = importProject(exportProject(projectId))
    const name = projectTitle(projectId)
    updateProject(copy.id, {
      title: translate(getSettings().language, 'team.localCopyTitle', { name })
    })
  }
  await pullProject(project, result)
  conflicts = conflicts.filter((item) => item.projectId !== projectId)
  result.conflicts = conflicts
  result.ok = true
  return result
}

/** The signed-in user's teams; an empty list while signed out. */
export async function teamListWorkspaces(): Promise<Team[]> {
  if (!getUser() || !hasSession()) return []
  return client.listWorkspaces()
}

/** Local projects linked to teams on the configured server. */
export function teamLocalProjects(): TeamLocalProject[] {
  const serverUrl = getBaseUrl()
  return listTeamProjects()
    .filter((row) => row.server_url === serverUrl)
    .map((row) => ({
      projectId: row.project_id,
      workspaceId: row.workspace_id,
      revision: row.revision,
      removed: row.removed === 1,
      writable: row.writable === 1,
      updatedAt: row.synced_at
    }))
}
