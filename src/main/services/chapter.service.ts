import { randomUUID } from 'crypto'
import { getDb } from '../db/client'
import type {
  Chapter,
  ChapterCreateInput,
  ChapterKind,
  ChapterPatch,
  MoveDirection
} from '../../shared/types'
import { toChapter, type ChapterRow } from './rows'

// Allowed parent kinds for each node kind; null means the project root.
const ALLOWED_PARENTS: Record<ChapterKind, Array<ChapterKind | null>> = {
  chapter: [null],
  scene: [null, 'chapter']
}

export function listChapters(projectId: string): Chapter[] {
  const rows = getDb()
    .prepare('SELECT * FROM chapters WHERE project_id = ? ORDER BY order_index')
    .all(projectId) as ChapterRow[]
  return rows.map(toChapter)
}

export function getChapter(id: string): Chapter {
  const row = getDb().prepare('SELECT * FROM chapters WHERE id = ?').get(id) as
    ChapterRow | undefined
  if (!row) throw new Error(`Chapter not found: ${id}`)
  return toChapter(row)
}

export function createChapter(input: ChapterCreateInput): Chapter {
  const db = getDb()
  let parentKind: ChapterKind | null = null
  if (input.parentId) {
    const parent = getChapter(input.parentId)
    if (parent.projectId !== input.projectId) throw new Error('Parent belongs to another project')
    parentKind = parent.kind
  }
  if (!ALLOWED_PARENTS[input.kind].includes(parentKind)) {
    throw new Error(`A ${input.kind} cannot be placed under ${parentKind ?? 'the project root'}`)
  }

  const id = randomUUID()
  const now = Date.now()
  db.transaction(() => {
    const { next } = db
      .prepare(
        `SELECT COALESCE(MAX(order_index), -1) + 1 AS next FROM chapters
         WHERE project_id = ? AND parent_id IS ?`
      )
      .get(input.projectId, input.parentId) as { next: number }
    db.prepare(
      `INSERT INTO chapters (id, project_id, parent_id, kind, title, order_index, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, input.projectId, input.parentId, input.kind, input.title, next, now, now)
    touchProject(input.projectId, now)
  })()
  return getChapter(id)
}

export function updateChapter(id: string, patch: ChapterPatch): Chapter {
  const current = getChapter(id)
  const touchesMarkers =
    patch.endingType !== undefined ||
    patch.endingName !== undefined ||
    patch.routeName !== undefined
  if (touchesMarkers && current.kind !== 'scene') {
    throw new Error('Only scenes can be marked as endings or route starts')
  }
  const pick = <T>(value: T | undefined, fallback: T): T => (value !== undefined ? value : fallback)
  const now = Date.now()
  getDb()
    .prepare(
      `UPDATE chapters SET title = ?, summary = ?, ending_type = ?, ending_name = ?, route_name = ?,
         updated_at = ?, version = version + 1
       WHERE id = ?`
    )
    .run(
      patch.title ?? current.title,
      pick(patch.summary, current.summary ?? null),
      pick(patch.endingType, current.endingType ?? null),
      pick(patch.endingName, current.endingName ?? null),
      pick(patch.routeName, current.routeName ?? null),
      now,
      id
    )
  touchProject(current.projectId, now)
  return getChapter(id)
}

export function moveChapter(id: string, direction: MoveDirection): void {
  const db = getDb()
  const current = getChapter(id)
  const sibling = db
    .prepare(
      direction === 'up'
        ? `SELECT * FROM chapters WHERE project_id = ? AND parent_id IS ? AND order_index < ?
           ORDER BY order_index DESC LIMIT 1`
        : `SELECT * FROM chapters WHERE project_id = ? AND parent_id IS ? AND order_index > ?
           ORDER BY order_index ASC LIMIT 1`
    )
    .get(current.projectId, current.parentId, current.orderIndex) as ChapterRow | undefined
  if (!sibling) return

  const now = Date.now()
  const setOrder = db.prepare(
    'UPDATE chapters SET order_index = ?, updated_at = ?, version = version + 1 WHERE id = ?'
  )
  db.transaction(() => {
    setOrder.run(sibling.order_index, now, current.id)
    setOrder.run(current.orderIndex, now, sibling.id)
    touchProject(current.projectId, now)
  })()
}

export function removeChapter(id: string): void {
  const current = getChapter(id)
  const db = getDb()
  db.transaction(() => {
    db.prepare('DELETE FROM chapters WHERE id = ?').run(id)
    touchProject(current.projectId, Date.now())
  })()
}

export function touchProject(projectId: string, now: number): void {
  getDb().prepare('UPDATE projects SET updated_at = ? WHERE id = ?').run(now, projectId)
}
