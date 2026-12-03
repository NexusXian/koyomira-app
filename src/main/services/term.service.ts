import { randomUUID } from 'crypto'
import type Database from 'better-sqlite3'
import { getDb } from '../db/client'
import type { Term, TermInput, TermLinkInput } from '../../shared/types'
import { touchProject } from './chapter.service'
import { toTerm, type TermLinkRow, type TermRow } from './rows'

export function listTerms(projectId: string): Term[] {
  const db = getDb()
  const rows = db
    .prepare('SELECT * FROM terms WHERE project_id = ? ORDER BY category, name COLLATE NOCASE')
    .all(projectId) as TermRow[]
  const links = new Map<string, TermLinkRow[]>()
  const rowsOf = db.prepare(
    `SELECT l.* FROM term_links l JOIN terms t ON t.id = l.term_id
     WHERE t.project_id = ? ORDER BY l.created_at, l.id`
  )
  for (const link of rowsOf.all(projectId) as TermLinkRow[]) {
    links.set(link.term_id, [...(links.get(link.term_id) ?? []), link])
  }
  return rows.map((r) => toTerm(r, links.get(r.id) ?? []))
}

export function getTerm(id: string): Term {
  const row = getDb().prepare('SELECT * FROM terms WHERE id = ?').get(id) as TermRow | undefined
  if (!row) throw new Error(`Term not found: ${id}`)
  const links = getDb()
    .prepare('SELECT * FROM term_links WHERE term_id = ? ORDER BY created_at, id')
    .all(id) as TermLinkRow[]
  return toTerm(row, links)
}

function assertUniqueName(projectId: string, name: string, exceptId?: string): void {
  const clash = getDb()
    .prepare('SELECT id FROM terms WHERE project_id = ? AND name = ? AND id IS NOT ?')
    .get(projectId, name, exceptId ?? null)
  if (clash) throw new Error(`A term named "${name}" already exists`)
}

/** Each link names one target, once; the target belongs to the project and is not the term itself. */
function assertLinks(
  db: Database.Database,
  projectId: string,
  termId: string,
  links: TermLinkInput[]
): void {
  const term = db.prepare('SELECT 1 FROM terms WHERE id = ? AND project_id = ?')
  const character = db.prepare('SELECT 1 FROM characters WHERE id = ? AND project_id = ?')
  const seen = new Set<string>()
  for (const link of links) {
    const key = link.relatedTermId
      ? `term:${link.relatedTermId}`
      : link.characterId
        ? `character:${link.characterId}`
        : ''
    if (!key || seen.has(key)) {
      throw new Error('Invalid links: every link needs one target, and each target only once')
    }
    seen.add(key)
    if (link.relatedTermId) {
      if (link.relatedTermId === termId || !term.get(link.relatedTermId, projectId)) {
        throw new Error(`Invalid links: ${link.relatedTermId} is not another term of this project`)
      }
    } else if (!character.get(link.characterId, projectId)) {
      throw new Error(`Invalid links: ${link.characterId} does not belong to this project`)
    }
  }
}

function insertLinks(
  db: Database.Database,
  termId: string,
  links: TermLinkInput[],
  now: number
): void {
  const insert = db.prepare(
    `INSERT INTO term_links (id, term_id, related_term_id, character_id, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
  for (const link of links) {
    insert.run(randomUUID(), termId, link.relatedTermId, link.characterId, link.note, now)
  }
}

/**
 * Replaces a term's links. Only project import calls it, once every entry exists, inside its
 * transaction; the project timestamp is left to that.
 */
export function setTermLinks(termId: string, links: TermLinkInput[]): void {
  const db = getDb()
  const row = db.prepare('SELECT project_id FROM terms WHERE id = ?').get(termId) as
    { project_id: string } | undefined
  if (!row) throw new Error(`Term not found: ${termId}`)
  assertLinks(db, row.project_id, termId, links)
  db.transaction(() => {
    db.prepare('DELETE FROM term_links WHERE term_id = ?').run(termId)
    insertLinks(db, termId, links, Date.now())
  })()
}

export function createTerm(projectId: string, input: TermInput, id: string = randomUUID()): Term {
  const db = getDb()
  assertUniqueName(projectId, input.name)
  assertLinks(db, projectId, id, input.links)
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
    insertLinks(db, id, input.links, now)
    touchProject(projectId, now)
  })()
  return getTerm(id)
}

export function updateTerm(id: string, input: TermInput): Term {
  const db = getDb()
  const current = getTerm(id)
  assertUniqueName(current.projectId, input.name, id)
  assertLinks(db, current.projectId, id, input.links)
  const now = Date.now()
  db.transaction(() => {
    db.prepare(
      `UPDATE terms SET name = ?, category = ?, description = ?, aliases = ?, preferred_form = ?,
          updated_at = ?, version = version + 1
        WHERE id = ?`
    ).run(
      input.name,
      input.category,
      input.description,
      JSON.stringify(input.aliases),
      input.preferredForm,
      now,
      id
    )
    db.prepare('DELETE FROM term_links WHERE term_id = ?').run(id)
    insertLinks(db, id, input.links, now)
    touchProject(current.projectId, now)
  })()
  return getTerm(id)
}

export function removeTerm(id: string): void {
  const current = getTerm(id)
  getDb().prepare('DELETE FROM terms WHERE id = ?').run(id)
  touchProject(current.projectId, Date.now())
}
