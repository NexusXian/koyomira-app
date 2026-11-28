import { randomUUID } from 'crypto'
import { getDb } from '../db/client'
import type {
  BranchCreateInput,
  BranchPatch,
  BranchScene,
  BranchSummary,
  Chapter,
  ID,
  ScriptBranch,
  ScriptLineDraft
} from '../../shared/types'
import { diffLines, diffStats, sameLines, type DiffStats } from '../../shared/diff'
import { getChapter, listChapters, touchProject } from './chapter.service'
import { listLines, validateDrafts } from './line.service'
import { getProject } from './project.service'
import { toBranch, type BranchRow, type BranchSceneRow } from './rows'
import { toDraft } from './snapshot.service'

export interface BranchSceneRowWithTitle extends BranchSceneRow {
  chapter_title: string
}

export function getBranch(branchId: string): ScriptBranch {
  const row = getDb().prepare('SELECT * FROM script_branches WHERE id = ?').get(branchId) as
    BranchRow | undefined
  if (!row) throw new Error(`Branch not found: ${branchId}`)
  return toBranch(row)
}

/** Scenes in reading order, using the same chapter/scene tree as the editor. */
function sceneOrder(projectId: string): Map<ID, number> {
  const byParent = new Map<ID | null, Chapter[]>()
  for (const chapter of listChapters(projectId)) {
    const list = byParent.get(chapter.parentId) ?? []
    list.push(chapter)
    byParent.set(chapter.parentId, list)
  }
  for (const list of byParent.values()) list.sort((a, b) => a.orderIndex - b.orderIndex)

  const order = new Map<ID, number>()
  let index = 0
  const walk = (parentId: ID | null): void => {
    for (const node of byParent.get(parentId) ?? []) {
      if (node.kind === 'scene') order.set(node.id, index++)
      walk(node.id)
    }
  }
  walk(null)
  return order
}

/** Every scene copy in the branch, with the scene title, in reading order. */
export function listBranchSceneRows(branchId: string): BranchSceneRowWithTitle[] {
  const branch = getBranch(branchId)
  const rows = getDb()
    .prepare(
      `SELECT s.*, c.title AS chapter_title
       FROM script_branch_scenes s JOIN chapters c ON c.id = s.chapter_id
       WHERE s.branch_id = ?`
    )
    .all(branchId) as BranchSceneRowWithTitle[]
  const order = sceneOrder(branch.projectId)
  const fallback = Number.MAX_SAFE_INTEGER
  return rows.sort(
    (a, b) => (order.get(a.chapter_id) ?? fallback) - (order.get(b.chapter_id) ?? fallback)
  )
}

function parseDrafts(json: string): ScriptLineDraft[] {
  return JSON.parse(json) as ScriptLineDraft[]
}

/** Fills the optional flags the same way `toDraft` does, so raw editor drafts diff cleanly. */
export function normalizeBranchDraft(line: ScriptLineDraft): ScriptLineDraft {
  return {
    id: line.id,
    type: line.type,
    characterId: line.characterId ?? null,
    monologue: Boolean(line.type === 'dialogue' && line.characterId && line.monologue),
    narration: Boolean(line.type === 'dialogue' && !line.characterId && line.narration),
    emotionLabel: line.emotionLabel ?? null,
    content: line.content,
    stageTag: line.stageTag,
    options: line.options,
    jumpTargetChapterId: line.jumpTargetChapterId ?? null,
    jumpNote: line.jumpNote,
    conditions: line.conditions,
    effects: line.effects
  }
}

export function parseBranchLines(json: string): ScriptLineDraft[] {
  return parseDrafts(json).map(normalizeBranchDraft)
}

function toBranchScene(row: BranchSceneRow): BranchScene {
  return {
    id: row.id,
    branchId: row.branch_id,
    chapterId: row.chapter_id,
    baseLines: parseBranchLines(row.base_lines_json),
    lines: parseBranchLines(row.lines_json),
    baseUpdatedAt: row.base_updated_at,
    updatedAt: row.updated_at
  }
}

function summarize(branch: BranchRow, rows: readonly BranchSceneRowWithTitle[]): BranchSummary {
  let changedSceneCount = 0
  let lastEditedAt: number | null = null
  const totals: DiffStats = { added: 0, removed: 0, changed: 0 }
  for (const row of rows) {
    const base = parseBranchLines(row.base_lines_json)
    const lines = parseBranchLines(row.lines_json)
    if (sameLines(base, lines)) continue
    changedSceneCount++
    const stats = diffStats(diffLines(base, lines))
    totals.added += stats.added
    totals.removed += stats.removed
    totals.changed += stats.changed
    lastEditedAt = Math.max(lastEditedAt ?? 0, row.updated_at)
  }
  return {
    ...toBranch(branch),
    sceneCount: rows.length,
    changedSceneCount,
    addedLines: totals.added,
    removedLines: totals.removed,
    changedLines: totals.changed,
    lastEditedAt
  }
}

export function listBranches(projectId: string): BranchSummary[] {
  getProject(projectId)
  const rows = getDb()
    .prepare('SELECT * FROM script_branches WHERE project_id = ? ORDER BY updated_at DESC')
    .all(projectId) as BranchRow[]
  return rows.map((row) => summarize(row, listBranchSceneRows(row.id)))
}

export function createBranch(projectId: string, input: BranchCreateInput): ScriptBranch {
  getProject(projectId)
  const db = getDb()
  const id = randomUUID()
  const now = Date.now()
  const name = input.name.trim()
  if (!name) throw new Error('Invalid name: must not be empty')

  db.transaction(() => {
    db.prepare(
      `INSERT INTO script_branches (id, project_id, name, description, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'active', ?, ?)`
    ).run(id, projectId, name, input.description ?? '', now, now)

    const insertScene = db.prepare(
      `INSERT INTO script_branch_scenes
         (id, branch_id, chapter_id, base_lines_json, lines_json, base_updated_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    const scenes = listChapters(projectId).filter((chapter) => chapter.kind === 'scene')
    for (const scene of scenes) {
      const json = JSON.stringify(listLines(scene.id).map(toDraft))
      insertScene.run(randomUUID(), id, scene.id, json, json, now, now)
    }
    touchProject(projectId, now)
  })()

  return getBranch(id)
}

export function updateBranch(branchId: string, patch: BranchPatch): ScriptBranch {
  const current = getBranch(branchId)
  const name = patch.name ?? current.name
  if (!name.trim()) throw new Error('Invalid name: must not be empty')
  getDb()
    .prepare(
      `UPDATE script_branches SET name = ?, description = ?, status = ?, updated_at = ?,
       version = version + 1 WHERE id = ?`
    )
    .run(
      name,
      patch.description ?? current.description,
      patch.status ?? current.status,
      Date.now(),
      branchId
    )
  return getBranch(branchId)
}

export function removeBranch(branchId: string): void {
  const result = getDb().prepare('DELETE FROM script_branches WHERE id = ?').run(branchId)
  if (result.changes === 0) throw new Error(`Branch not found: ${branchId}`)
}

function requireScene(branch: ScriptBranch, chapterId: string): Chapter {
  const chapter = getChapter(chapterId)
  if (chapter.projectId !== branch.projectId || chapter.kind !== 'scene') {
    throw new Error(`Chapter ${chapterId} is not a scene of this project`)
  }
  return chapter
}

const INSERT_SCENE = `INSERT INTO script_branch_scenes
  (id, branch_id, chapter_id, base_lines_json, lines_json, base_updated_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?)`

/** The branch's copy of a scene; a scene added after the branch was created starts from main. */
export function getBranchScene(branchId: string, chapterId: string): BranchScene {
  const branch = getBranch(branchId)
  requireScene(branch, chapterId)
  const db = getDb()
  let row = db
    .prepare('SELECT * FROM script_branch_scenes WHERE branch_id = ? AND chapter_id = ?')
    .get(branchId, chapterId) as BranchSceneRow | undefined
  if (!row) {
    const now = Date.now()
    const json = JSON.stringify(listLines(chapterId).map(toDraft))
    db.prepare(INSERT_SCENE).run(randomUUID(), branchId, chapterId, json, json, now, now)
    row = db
      .prepare('SELECT * FROM script_branch_scenes WHERE branch_id = ? AND chapter_id = ?')
      .get(branchId, chapterId) as BranchSceneRow
  }
  return toBranchScene(row)
}

/** Saves branch content only; the main script, its word counts and its statistics stay untouched. */
export function saveBranchScene(
  branchId: string,
  chapterId: string,
  drafts: ScriptLineDraft[]
): void {
  const branch = getBranch(branchId)
  if (branch.status !== 'active') throw new Error('Archived branches cannot be edited')
  requireScene(branch, chapterId)
  validateDrafts(branch.projectId, drafts)

  const db = getDb()
  const now = Date.now()
  const json = JSON.stringify(drafts.map(normalizeBranchDraft))
  db.transaction(() => {
    const row = db
      .prepare('SELECT id FROM script_branch_scenes WHERE branch_id = ? AND chapter_id = ?')
      .get(branchId, chapterId) as { id: string } | undefined
    if (row) {
      db.prepare(
        `UPDATE script_branch_scenes SET lines_json = ?, updated_at = ?, version = version + 1
         WHERE id = ?`
      ).run(json, now, row.id)
    } else {
      // A scene created after the branch: the current main content is its baseline.
      const base = JSON.stringify(listLines(chapterId).map(toDraft))
      db.prepare(INSERT_SCENE).run(randomUUID(), branchId, chapterId, base, json, now, now)
    }
    db.prepare('UPDATE script_branches SET updated_at = ?, version = version + 1 WHERE id = ?').run(
      now,
      branchId
    )
  })()
}
