import { getDb } from '../db/client'

export interface TeamProjectRow {
  project_id: string
  workspace_id: string
  server_url: string
  revision: number
  hash: string
  synced_at: number
  removed: number
  writable: number
}

export function isTeamProject(projectId: string): boolean {
  return Boolean(getDb().prepare('SELECT 1 FROM team_projects WHERE project_id = ?').get(projectId))
}

export function listTeamProjects(): TeamProjectRow[] {
  return getDb().prepare('SELECT * FROM team_projects').all() as TeamProjectRow[]
}

export function getTeamProject(projectId: string): TeamProjectRow | null {
  const row = getDb().prepare('SELECT * FROM team_projects WHERE project_id = ?').get(projectId) as
    TeamProjectRow | undefined
  return row ?? null
}

export function saveTeamProject(row: TeamProjectRow): void {
  getDb()
    .prepare(
      `INSERT INTO team_projects (project_id, workspace_id, server_url, revision, hash, synced_at, removed, writable)
       VALUES (@project_id, @workspace_id, @server_url, @revision, @hash, @synced_at, @removed, @writable)
       ON CONFLICT(project_id) DO UPDATE SET
         workspace_id = excluded.workspace_id,
         server_url = excluded.server_url,
         revision = excluded.revision,
         hash = excluded.hash,
         synced_at = excluded.synced_at,
         removed = excluded.removed,
         writable = excluded.writable`
    )
    .run(row)
}

/** Unlinks the project from its team; the local project stays as a personal project. */
export function removeTeamProject(projectId: string): void {
  getDb().prepare('DELETE FROM team_projects WHERE project_id = ?').run(projectId)
}
