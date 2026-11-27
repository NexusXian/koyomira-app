import { randomUUID } from 'crypto'
import { getDb } from '../db/client'
import type { Snippet, SnippetFileEntry, SnippetInput } from '../../shared/types'
import { touchProject } from './chapter.service'
import { parseSnippet } from './parse'
import { toSnippet, type SnippetRow } from './rows'
import { arr, obj } from './validate'

const FORMAT = 'koyomira-snippets'
const FORMAT_VERSION = 1

export function listSnippets(projectId: string): Snippet[] {
  const rows = getDb()
    .prepare('SELECT * FROM snippets WHERE project_id = ? ORDER BY category, name, id')
    .all(projectId) as SnippetRow[]
  return rows.map(toSnippet)
}

function getRow(id: string): SnippetRow {
  const row = getDb().prepare('SELECT * FROM snippets WHERE id = ?').get(id) as
    SnippetRow | undefined
  if (!row) throw new Error(`Snippet not found: ${id}`)
  return row
}

export function createSnippet(projectId: string, input: SnippetInput): Snippet {
  const db = getDb()
  const id = randomUUID()
  const now = Date.now()
  db.transaction(() => {
    db.prepare(
      `INSERT INTO snippets (id, project_id, name, category, lines_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(id, projectId, input.name, input.category, JSON.stringify(input.lines), now, now)
    touchProject(projectId, now)
  })()
  return toSnippet(getRow(id))
}

export function updateSnippet(id: string, input: SnippetInput): Snippet {
  const db = getDb()
  const current = getRow(id)
  const now = Date.now()
  db.transaction(() => {
    db.prepare(
      `UPDATE snippets SET name = ?, category = ?, lines_json = ?, updated_at = ?,
         version = version + 1 WHERE id = ?`
    ).run(input.name, input.category, JSON.stringify(input.lines), now, id)
    touchProject(current.project_id, now)
  })()
  return toSnippet(getRow(id))
}

export function removeSnippet(id: string): void {
  const current = getRow(id)
  const now = Date.now()
  getDb().transaction(() => {
    getDb().prepare('DELETE FROM snippets WHERE id = ?').run(id)
    touchProject(current.project_id, now)
  })()
}

/** Everything a snippet file holds, without ids or timestamps. */
export function exportSnippets(projectId: string): string {
  const snippets: SnippetFileEntry[] = listSnippets(projectId).map(({ name, category, lines }) => ({
    name,
    category,
    lines
  }))
  return JSON.stringify({ format: FORMAT, version: FORMAT_VERSION, snippets })
}

/** Adds every snippet in the file as a new snippet; ids are regenerated. */
export function importSnippets(projectId: string, json: string): Snippet[] {
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    throw new Error('Invalid snippet file: not JSON')
  }
  const root = obj(data, 'file')
  if (root.format !== FORMAT) throw new Error('Invalid snippet file: unknown format')
  if (root.version !== FORMAT_VERSION) {
    throw new Error(`Unsupported snippet file version: ${String(root.version)}`)
  }
  const inputs = arr(root.snippets, 'snippets', 1000).map(parseSnippet)
  return getDb().transaction(() => inputs.map((input) => createSnippet(projectId, input)))()
}
