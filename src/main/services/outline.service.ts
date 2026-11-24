import { randomUUID } from 'crypto'
import { getDb } from '../db/client'
import type { Outline } from '../../shared/types'
import { touchProject } from './chapter.service'
import { getProject } from './project.service'
import { toOutline, type OutlineRow } from './rows'

export function getOutline(projectId: string): Outline | null {
  const row = getDb().prepare('SELECT * FROM outlines WHERE project_id = ?').get(projectId) as
    OutlineRow | undefined
  return row ? toOutline(row) : null
}

export function saveOutline(projectId: string, content: string): Outline {
  getProject(projectId)
  const db = getDb()
  const now = Date.now()
  db.transaction(() => {
    const result = db
      .prepare(
        `INSERT INTO outlines (id, project_id, content, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(project_id) DO UPDATE SET content = excluded.content,
           updated_at = excluded.updated_at, version = version + 1
         WHERE outlines.content != excluded.content`
      )
      .run(randomUUID(), projectId, content, now, now)
    if (result.changes > 0) touchProject(projectId, now)
  })()
  return getOutline(projectId)!
}
