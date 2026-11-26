import { randomUUID } from 'crypto'
import type Database from 'better-sqlite3'
import { getDb } from '../db/client'
import type {
  PlotThread,
  PlotThreadChapter,
  PlotThreadInput,
  PlotThreadStatus
} from '../../shared/types'
import { touchProject } from './chapter.service'
import { toThread, toThreadLink, type PlotThreadLinkRow, type PlotThreadRow } from './rows'

// The thread's single references to scenes, mirrored into the link table.
const SINGULAR = [
  ['firstChapterId', 'first_appearance'],
  ['plannedChapterId', 'planned_resolution'],
  ['resolvedChapterId', 'actual_resolution']
] as const

const LINK_INSERT =
  'INSERT OR IGNORE INTO plot_thread_chapters (id, plot_thread_id, chapter_id, relation, created_at)' +
  ' VALUES (?, ?, ?, ?, ?)'

export function listThreads(projectId: string): PlotThread[] {
  const db = getDb()
  const rows = db
    .prepare('SELECT * FROM plot_threads WHERE project_id = ? ORDER BY created_at, id')
    .all(projectId) as PlotThreadRow[]
  const links = db.prepare(
    'SELECT * FROM plot_thread_chapters WHERE plot_thread_id = ? ORDER BY created_at, id'
  )
  return rows.map((r) => toThread(r, links.all(r.id) as PlotThreadLinkRow[]))
}

export function getThread(id: string): PlotThread {
  const row = getRow(id)
  const links = getDb()
    .prepare('SELECT * FROM plot_thread_chapters WHERE plot_thread_id = ? ORDER BY created_at, id')
    .all(id) as PlotThreadLinkRow[]
  return toThread(row, links)
}

function getRow(id: string): PlotThreadRow {
  const row = getDb().prepare('SELECT * FROM plot_threads WHERE id = ?').get(id) as
    PlotThreadRow | undefined
  if (!row) throw new Error(`Plot thread not found: ${id}`)
  return row
}

function assertScenes(db: Database.Database, projectId: string, ids: string[]): void {
  const stmt = db.prepare('SELECT kind FROM chapters WHERE id = ? AND project_id = ?')
  for (const id of ids) {
    const row = stmt.get(id, projectId) as { kind: string } | undefined
    if (!row || row.kind !== 'scene') {
      throw new Error(`Invalid scene reference: ${id} is not a scene of this project`)
    }
  }
}

function sceneRefs(input: PlotThreadInput): string[] {
  return [
    input.firstChapterId,
    input.plannedChapterId,
    input.resolvedChapterId,
    ...input.relatedChapterIds
  ].filter((id): id is string => Boolean(id))
}

function assertCharacters(db: Database.Database, projectId: string, ids: string[]): void {
  const stmt = db.prepare('SELECT 1 FROM characters WHERE id = ? AND project_id = ?')
  for (const id of ids) {
    if (!stmt.get(id, projectId)) {
      throw new Error(`Invalid characterIds: ${id} does not belong to this project`)
    }
  }
}

/** With a resolution scene a thread is resolved unless abandoned; "resolved" without one is open. */
function effectiveStatus(input: PlotThreadInput): PlotThreadStatus {
  if (input.status === 'abandoned') return 'abandoned'
  if (input.resolvedChapterId) return 'resolved'
  return input.status === 'resolved' ? 'open' : input.status
}

function syncLinks(
  db: Database.Database,
  threadId: string,
  input: PlotThreadInput,
  now: number
): void {
  const insert = db.prepare(LINK_INSERT)
  for (const [key, relation] of SINGULAR) {
    const chapterId = input[key]
    if (chapterId) insert.run(randomUUID(), threadId, chapterId, relation, now)
  }
  for (const chapterId of input.relatedChapterIds) {
    insert.run(randomUUID(), threadId, chapterId, 'related', now)
  }
}

export function createThread(projectId: string, input: PlotThreadInput): PlotThread {
  const db = getDb()
  assertScenes(db, projectId, sceneRefs(input))
  assertCharacters(db, projectId, input.characterIds)
  const id = randomUUID()
  const now = Date.now()
  db.transaction(() => {
    db.prepare(
      `INSERT INTO plot_threads (id, project_id, title, description, status, first_chapter_id,
         planned_chapter_id, resolved_chapter_id, notes, character_ids, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      projectId,
      input.title,
      input.description,
      effectiveStatus(input),
      input.firstChapterId,
      input.plannedChapterId,
      input.resolvedChapterId,
      input.notes,
      JSON.stringify(input.characterIds),
      now,
      now
    )
    syncLinks(db, id, input, now)
    touchProject(projectId, now)
  })()
  return getThread(id)
}

export function updateThread(id: string, input: PlotThreadInput): PlotThread {
  const db = getDb()
  const current = getRow(id)
  assertScenes(db, current.project_id, sceneRefs(input))
  assertCharacters(db, current.project_id, input.characterIds)
  const now = Date.now()
  db.transaction(() => {
    db.prepare(
      `UPDATE plot_threads SET title = ?, description = ?, status = ?, first_chapter_id = ?,
         planned_chapter_id = ?, resolved_chapter_id = ?, notes = ?, character_ids = ?,
         updated_at = ?, version = version + 1
       WHERE id = ?`
    ).run(
      input.title,
      input.description,
      effectiveStatus(input),
      input.firstChapterId,
      input.plannedChapterId,
      input.resolvedChapterId,
      input.notes,
      JSON.stringify(input.characterIds),
      now,
      id
    )
    db.prepare('DELETE FROM plot_thread_chapters WHERE plot_thread_id = ?').run(id)
    syncLinks(db, id, input, now)
    touchProject(current.project_id, now)
  })()
  return getThread(id)
}

export function removeThread(id: string): void {
  const current = getRow(id)
  const now = Date.now()
  getDb().transaction(() => {
    getDb().prepare('DELETE FROM plot_threads WHERE id = ?').run(id)
    touchProject(current.project_id, now)
  })()
}

/** Marks a scene as related to the thread; linking it twice is not an error. */
export function linkScene(threadId: string, chapterId: string): PlotThreadChapter {
  const db = getDb()
  const thread = getRow(threadId)
  assertScenes(db, thread.project_id, [chapterId])
  const now = Date.now()
  db.transaction(() => {
    db.prepare(LINK_INSERT).run(randomUUID(), threadId, chapterId, 'related', now)
    touchProject(thread.project_id, now)
  })()
  return toThreadLink(
    db
      .prepare(
        `SELECT * FROM plot_thread_chapters
         WHERE plot_thread_id = ? AND chapter_id = ? AND relation = 'related'`
      )
      .get(threadId, chapterId) as PlotThreadLinkRow
  )
}

/** Only "related" links can be removed; the others follow the thread's own fields. */
export function unlinkScene(linkId: string): void {
  const db = getDb()
  const link = db
    .prepare("SELECT * FROM plot_thread_chapters WHERE id = ? AND relation = 'related'")
    .get(linkId) as PlotThreadLinkRow | undefined
  if (!link) throw new Error(`Link not found: ${linkId}`)
  const now = Date.now()
  db.transaction(() => {
    db.prepare('DELETE FROM plot_thread_chapters WHERE id = ?').run(linkId)
    touchProject(getRow(link.plot_thread_id).project_id, now)
  })()
}

/** Drops the character from every thread of the project; called when it is deleted. */
export function forgetCharacter(projectId: string, characterId: string, now: number): void {
  const db = getDb()
  const rows = db
    .prepare(
      'SELECT id, character_ids FROM plot_threads WHERE project_id = ? AND character_ids LIKE ?'
    )
    .all(projectId, `%${characterId}%`) as Array<{ id: string; character_ids: string }>
  const update = db.prepare(
    'UPDATE plot_threads SET character_ids = ?, updated_at = ?, version = version + 1 WHERE id = ?'
  )
  for (const row of rows) {
    const ids = JSON.parse(row.character_ids) as string[]
    if (!ids.includes(characterId)) continue
    update.run(JSON.stringify(ids.filter((x) => x !== characterId)), now, row.id)
  }
}
