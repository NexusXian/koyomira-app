import { getDb } from '../db/client'

export interface CloudProjectRow {
  cloud_id: string
  local_id: string | null
  revision: number
  hash: string
  synced_at: number
  deleted: number
}

export function listCloudProjects(): CloudProjectRow[] {
  return getDb().prepare('SELECT * FROM cloud_projects').all() as CloudProjectRow[]
}

export function getCloudById(cloudId: string): CloudProjectRow | null {
  const row = getDb().prepare('SELECT * FROM cloud_projects WHERE cloud_id = ?').get(cloudId) as
    CloudProjectRow | undefined
  return row ?? null
}

export function getCloudByLocal(localId: string): CloudProjectRow | null {
  const row = getDb()
    .prepare('SELECT * FROM cloud_projects WHERE local_id = ? ORDER BY synced_at DESC LIMIT 1')
    .get(localId) as CloudProjectRow | undefined
  return row ?? null
}

export function saveCloudProject(row: CloudProjectRow): void {
  getDb()
    .prepare(
      `INSERT INTO cloud_projects (cloud_id, local_id, revision, hash, synced_at, deleted)
       VALUES (@cloud_id, @local_id, @revision, @hash, @synced_at, @deleted)
       ON CONFLICT(cloud_id) DO UPDATE SET
         local_id = excluded.local_id,
         revision = excluded.revision,
         hash = excluded.hash,
         synced_at = excluded.synced_at,
         deleted = excluded.deleted`
    )
    .run(row)
}

export function removeCloudProject(cloudId: string): void {
  getDb().prepare('DELETE FROM cloud_projects WHERE cloud_id = ?').run(cloudId)
}

/** Marks a locally deleted project so the next sync sends the cloud tombstone. */
export function markCloudProjectDeleted(localId: string): void {
  const row = getCloudByLocal(localId)
  if (!row) return
  saveCloudProject({ ...row, deleted: 1, hash: '', synced_at: Date.now() })
}
