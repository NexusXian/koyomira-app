import { randomUUID } from 'crypto'
import { getDb } from '../db/client'
import type { RestoreResult } from '../../shared/api'
import type {
  ScriptLine,
  ScriptLineDraft,
  SnapshotDetail,
  SnapshotMeta,
  SnapshotReason
} from '../../shared/types'
import { getChapter } from './chapter.service'
import { listCharacters } from './character.service'
import { listLines, saveLines } from './line.service'
import { toSnapshot, toSnapshotMeta, type SnapshotRow } from './rows'

export function listSnapshots(chapterId: string): SnapshotMeta[] {
  const rows = getDb()
    .prepare(
      `SELECT id, chapter_id, reason, word_count, created_at, updated_at, version
       FROM chapter_snapshots WHERE chapter_id = ? ORDER BY created_at DESC`
    )
    .all(chapterId) as Omit<SnapshotRow, 'lines_json'>[]
  return rows.map(toSnapshotMeta)
}

/** The snapshot's metadata and the script it holds, for comparison and preview. */
export function getSnapshot(snapshotId: string): SnapshotDetail {
  const row = getDb().prepare('SELECT * FROM chapter_snapshots WHERE id = ?').get(snapshotId) as
    SnapshotRow | undefined
  if (!row) throw new Error(`Snapshot not found: ${snapshotId}`)
  const lines = (JSON.parse(row.lines_json) as ScriptLineDraft[]).map((d) => ({
    ...d,
    // Snapshots from before narration was its own flag stored narration as a speakerless line.
    narration: d.narration ?? (d.type === 'dialogue' && !d.characterId)
  }))
  return { ...toSnapshotMeta(row), lines }
}

/** Returns null when `skipIfUnchanged` is set and the content matches the latest snapshot. */
export function createSnapshot(
  chapterId: string,
  reason: SnapshotReason,
  skipIfUnchanged = false
): SnapshotMeta | null {
  const db = getDb()
  const chapter = getChapter(chapterId)
  const linesJson = JSON.stringify(listLines(chapterId).map(toDraft))

  if (skipIfUnchanged) {
    const latest = db
      .prepare(
        'SELECT lines_json FROM chapter_snapshots WHERE chapter_id = ? ORDER BY created_at DESC LIMIT 1'
      )
      .get(chapterId) as { lines_json: string } | undefined
    if (latest?.lines_json === linesJson) return null
  }

  const id = randomUUID()
  const now = Date.now()
  db.prepare(
    `INSERT INTO chapter_snapshots (id, chapter_id, reason, word_count, lines_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, chapterId, reason, chapter.wordCount, linesJson, now, now)

  return toSnapshotMeta(
    db.prepare('SELECT * FROM chapter_snapshots WHERE id = ?').get(id) as SnapshotRow
  )
}

export function removeSnapshot(snapshotId: string): void {
  const result = getDb().prepare('DELETE FROM chapter_snapshots WHERE id = ?').run(snapshotId)
  if (result.changes === 0) throw new Error(`Snapshot not found: ${snapshotId}`)
}

export function restoreSnapshot(snapshotId: string): RestoreResult {
  const db = getDb()
  const row = db.prepare('SELECT * FROM chapter_snapshots WHERE id = ?').get(snapshotId) as
    SnapshotRow | undefined
  if (!row) throw new Error(`Snapshot not found: ${snapshotId}`)
  const snapshot = toSnapshot(row)
  const chapterRow = getChapter(snapshot.chapterId)
  // Characters deleted after the snapshot was taken fall back to no speaker.
  const known = new Set(listCharacters(chapterRow.projectId).map((c) => c.id))
  const drafts = (JSON.parse(snapshot.linesJson) as ScriptLineDraft[]).map((d) => ({
    ...d,
    characterId: d.characterId && known.has(d.characterId) ? d.characterId : null,
    // Snapshots from before narration was its own flag stored narration as a speakerless line.
    narration: d.narration ?? (d.type === 'dialogue' && !d.characterId)
  }))

  const chapter = db.transaction(() => {
    createSnapshot(snapshot.chapterId, 'before_restore')
    return saveLines(snapshot.chapterId, drafts)
  })()
  return { chapter, lines: listLines(snapshot.chapterId) }
}

export function toDraft(line: ScriptLine): ScriptLineDraft {
  return {
    id: line.id,
    type: line.type,
    characterId: line.characterId,
    monologue: line.monologue,
    narration: line.narration,
    emotionLabel: line.emotionLabel,
    content: line.content,
    stageTag: line.stageTag,
    options: line.options,
    jumpTargetChapterId: line.jumpTargetChapterId,
    jumpNote: line.jumpNote,
    conditions: line.conditions,
    effects: line.effects
  }
}
