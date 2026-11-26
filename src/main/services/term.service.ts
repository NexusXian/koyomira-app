import { randomUUID } from 'crypto'
import { getDb } from '../db/client'
import type { Term, TermInput } from '../../shared/types'
import { touchProject } from './chapter.service'
import { toTerm, type TermRow } from './rows'

export function listTerms(projectId: string): Term[] {
  const rows = getDb()
    .prepare('SELECT * FROM terms WHERE project_id = ? ORDER BY category, name COLLATE NOCASE')
    .all(projectId) as TermRow[]
  return rows.map(toTerm)
}

export function getTerm(id: string): Term {
  const row = getDb().prepare('SELECT * FROM terms WHERE id = ?').get(id) as TermRow | undefined
  if (!row) throw new Error(`Term not found: ${id}`)
  return toTerm(row)
}

function assertUniqueName(projectId: string, name: string, exceptId?: string): void {
  const clash = getDb()
    .prepare('SELECT id FROM terms WHERE project_id = ? AND name = ? AND id IS NOT ?')
    .get(projectId, name, exceptId ?? null)
  if (clash) throw new Error(`A term named "${name}" already exists`)
}

export function createTerm(projectId: string, input: TermInput): Term {
  const db = getDb()
  assertUniqueName(projectId, input.name)
  const id = randomUUID()
  const now = Date.now()
  db.transaction(() => {
    db.prepare(
      `INSERT INTO terms (id, project_id, name, category, description, aliases, preferred_form,
         created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      projectId,
      input.name,
      input.category,
      input.description,
      JSON.stringify(input.aliases),
      input.preferredForm,
      now,
      now
    )
    touchProject(projectId, now)
  })()
  return getTerm(id)
}

export function updateTerm(id: string, input: TermInput): Term {
  const current = getTerm(id)
  assertUniqueName(current.projectId, input.name, id)
  const now = Date.now()
  getDb()
    .prepare(
      `UPDATE terms SET name = ?, category = ?, description = ?, aliases = ?, preferred_form = ?,
         updated_at = ?, version = version + 1
       WHERE id = ?`
    )
    .run(
      input.name,
      input.category,
      input.description,
      JSON.stringify(input.aliases),
      input.preferredForm,
      now,
      id
    )
  touchProject(current.projectId, now)
  return getTerm(id)
}

export function removeTerm(id: string): void {
  const current = getTerm(id)
  getDb().prepare('DELETE FROM terms WHERE id = ?').run(id)
  touchProject(current.projectId, Date.now())
}
