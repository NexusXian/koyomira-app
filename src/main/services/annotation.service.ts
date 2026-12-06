import { randomUUID } from 'crypto'
import type Database from 'better-sqlite3'
import { getDb } from '../db/client'
import type { Annotation, AnnotationInput } from '../../shared/types'
import { touchProject } from './chapter.service'
import { toAnnotation, type AnnotationRow } from './rows'

// The annotated line may be deleted after the note is written, so anchoring is checked on read.
const SELECT_ANNOTATION = `SELECT a.*, EXISTS(SELECT 1 FROM script_lines l WHERE l.id = a.line_id) AS anchored
  FROM annotations a`

export function listAnnotations(projectId: string): Annotation[] {
  const rows = getDb()
    .prepare(`${SELECT_ANNOTATION} WHERE a.project_id = ? ORDER BY a.created_at, a.id`)
    .all(projectId) as AnnotationRow[]
  return rows.map(toAnnotation)
}

function getRow(id: string): AnnotationRow {
  const row = getDb().prepare(`${SELECT_ANNOTATION} WHERE a.id = ?`).get(id) as
    AnnotationRow | undefined
  if (!row) throw new Error(`Annotation not found: ${id}`)
  return row
}

function assertChapter(db: Database.Database, projectId: string, chapterId: string): void {
  if (
    !db.prepare('SELECT 1 FROM chapters WHERE id = ? AND project_id = ?').get(chapterId, projectId)
  ) {
    throw new Error(`Invalid chapterId: ${chapterId} does not belong to this project`)
  }
}

function assertScene(db: Database.Database, projectId: string, chapterId: string): void {
  const row = db
    .prepare('SELECT kind FROM chapters WHERE id = ? AND project_id = ?')
    .get(chapterId, projectId) as { kind: string } | undefined
  if (!row || row.kind !== 'scene') {
    throw new Error(`Invalid linkChapterId: ${chapterId} is not a scene of this project`)
  }
}

function assertLine(db: Database.Database, chapterId: string, lineId: string): void {
  if (
    !db.prepare('SELECT 1 FROM script_lines WHERE id = ? AND chapter_id = ?').get(lineId, chapterId)
  ) {
    throw new Error(`Invalid lineId: ${lineId} is not a line of this scene`)
  }
}

/** The account that wrote a note, and the name it went by at the time. */
export interface AnnotationAuthor {
  id: number
  name: string
}

export function createAnnotation(
  projectId: string,
  chapterId: string,
  input: AnnotationInput,
  author: AnnotationAuthor | null
): Annotation {
  const db = getDb()
  assertChapter(db, projectId, chapterId)
  if (input.linkChapterId) assertScene(db, projectId, input.linkChapterId)
  if (input.lineId) assertLine(db, chapterId, input.lineId)
  const id = randomUUID()
  const now = Date.now()
  db.transaction(() => {
    db.prepare(
      `INSERT INTO annotations (id, project_id, chapter_id, line_id, quote, body, status,
         link_chapter_id, created_by, created_by_name, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      projectId,
      chapterId,
      input.lineId,
      input.quote,
      input.body,
      input.status,
      input.linkChapterId,
      author?.id ?? null,
      author?.name ?? '',
      now,
      now
    )
    touchProject(projectId, now)
  })()
  return toAnnotation(getRow(id))
}

export function updateAnnotation(id: string, input: AnnotationInput): Annotation {
  const db = getDb()
  const current = getRow(id)
  if (input.linkChapterId) assertScene(db, current.project_id, input.linkChapterId)
  // A line deleted since the note was written may stay referenced; a new reference must exist.
  if (input.lineId && input.lineId !== current.line_id) {
    assertLine(db, current.chapter_id, input.lineId)
  }
  const now = Date.now()
  db.transaction(() => {
    db.prepare(
      `UPDATE annotations SET line_id = ?, quote = ?, body = ?, status = ?, link_chapter_id = ?,
         updated_at = ?, version = version + 1
       WHERE id = ?`
    ).run(input.lineId, input.quote, input.body, input.status, input.linkChapterId, now, id)
    touchProject(current.project_id, now)
  })()
  return toAnnotation(getRow(id))
}

export function removeAnnotation(id: string): void {
  const current = getRow(id)
  const now = Date.now()
  getDb().transaction(() => {
    getDb().prepare('DELETE FROM annotations WHERE id = ?').run(id)
    touchProject(current.project_id, now)
  })()
}
