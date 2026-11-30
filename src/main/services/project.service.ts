import { randomUUID } from 'crypto'
import { getDb } from '../db/client'
import type { Project, ProjectCreateInput, ProjectPatch } from '../../shared/types'
import { toProject, type ProjectRow } from './rows'

export function listProjects(): Project[] {
  const rows = getDb()
    .prepare('SELECT * FROM projects ORDER BY updated_at DESC')
    .all() as ProjectRow[]
  return rows.map(toProject)
}

export function getProject(id: string): Project {
  const row = getDb().prepare('SELECT * FROM projects WHERE id = ?').get(id) as
    ProjectRow | undefined
  if (!row) throw new Error(`Project not found: ${id}`)
  return toProject(row)
}

export function createProject(input: ProjectCreateInput, id: string = randomUUID()): Project {
  const now = Date.now()
  getDb()
    .prepare(
      `INSERT INTO projects (id, title, subtitle, description, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(id, input.title, input.subtitle ?? null, input.description ?? null, now, now)
  return getProject(id)
}

export function updateProject(id: string, patch: ProjectPatch): Project {
  const current = getProject(id)
  getDb()
    .prepare(
      `UPDATE projects SET title = ?, subtitle = ?, description = ?, target_words = ?, daily_goal = ?,
       updated_at = ?, version = version + 1 WHERE id = ?`
    )
    .run(
      patch.title ?? current.title,
      patch.subtitle !== undefined ? patch.subtitle : (current.subtitle ?? null),
      patch.description !== undefined ? patch.description : (current.description ?? null),
      patch.targetWords !== undefined ? patch.targetWords : current.targetWords,
      patch.dailyGoal !== undefined ? patch.dailyGoal : current.dailyGoal,
      Date.now(),
      id
    )
  return getProject(id)
}

export function removeProject(id: string): void {
  getDb().prepare('DELETE FROM projects WHERE id = ?').run(id)
}
