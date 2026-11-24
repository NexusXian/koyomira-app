import { getDb } from '../db/client'
import type { Chapter, ScriptLine, ScriptLineDraft } from '../../shared/types'
import { countWords } from '../../shared/wordCount'
import { getChapter, touchProject } from './chapter.service'
import { toLine, type LineRow } from './rows'

export function listLines(chapterId: string): ScriptLine[] {
  const rows = getDb()
    .prepare('SELECT * FROM script_lines WHERE chapter_id = ? ORDER BY order_index')
    .all(chapterId) as LineRow[]
  return rows.map(toLine)
}

/**
 * Replaces the chapter's lines with `drafts` in a single transaction.
 * Unchanged lines keep their version; changed or moved lines get version + 1.
 */
export function saveLines(chapterId: string, drafts: ScriptLineDraft[]): Chapter {
  const db = getDb()
  const chapter = getChapter(chapterId)
  const now = Date.now()

  const existing = new Map<string, LineRow>()
  for (const row of db
    .prepare('SELECT * FROM script_lines WHERE chapter_id = ?')
    .all(chapterId) as LineRow[]) {
    existing.set(row.id, row)
  }

  const characterIds = new Set(
    (
      db.prepare('SELECT id FROM characters WHERE project_id = ?').all(chapter.projectId) as {
        id: string
      }[]
    ).map((r) => r.id)
  )
  for (const d of drafts) {
    if (d.characterId && !characterIds.has(d.characterId)) {
      throw new Error(`Character ${d.characterId} does not belong to this project`)
    }
  }

  const owner = db.prepare('SELECT chapter_id FROM script_lines WHERE id = ?')
  const insert = db.prepare(
    `INSERT INTO script_lines (id, chapter_id, order_index, type, character_id, monologue,
       emotion_label, content, stage_tag, options_json, jump_target_chapter_id, jump_note, created_at, updated_at, version)
     VALUES (@id, @chapter_id, @order_index, @type, @character_id, @monologue,
       @emotion_label, @content, @stage_tag, @options_json, @jump_target_chapter_id, @jump_note, @created_at, @updated_at, 1)`
  )
  const update = db.prepare(
    `UPDATE script_lines SET order_index = @order_index, type = @type, character_id = @character_id,
       monologue = @monologue, emotion_label = @emotion_label, content = @content, stage_tag = @stage_tag,
       options_json = @options_json, jump_target_chapter_id = @jump_target_chapter_id,
       jump_note = @jump_note, updated_at = @updated_at, version = version + 1
     WHERE id = @id`
  )
  const remove = db.prepare('DELETE FROM script_lines WHERE id = ?')

  db.transaction(() => {
    const kept = new Set<string>()
    drafts.forEach((d, index) => {
      const row = {
        id: d.id,
        chapter_id: chapterId,
        order_index: index,
        type: d.type,
        character_id: d.characterId ?? null,
        monologue: d.type === 'dialogue' && d.characterId && d.monologue ? 1 : 0,
        emotion_label: d.emotionLabel ?? null,
        content: d.content,
        stage_tag: d.stageTag ?? null,
        options_json: d.options ? JSON.stringify(d.options) : null,
        jump_target_chapter_id: d.jumpTargetChapterId ?? null,
        jump_note: d.jumpNote ?? null,
        created_at: now,
        updated_at: now
      }
      kept.add(d.id)
      const prev = existing.get(d.id)
      if (!prev) {
        const other = owner.get(d.id) as { chapter_id: string } | undefined
        if (other) throw new Error(`Line ${d.id} belongs to another chapter`)
        insert.run(row)
      } else if (lineChanged(prev, row)) {
        update.run(row)
      }
    })
    for (const id of existing.keys()) if (!kept.has(id)) remove.run(id)

    db.prepare(
      `UPDATE chapters SET word_count = ?, updated_at = ?, version = version + 1 WHERE id = ?`
    ).run(countWords(drafts), now, chapterId)
    touchProject(chapter.projectId, now)
  })()

  return getChapter(chapterId)
}

const COMPARED: Array<keyof LineRow> = [
  'order_index',
  'type',
  'character_id',
  'monologue',
  'emotion_label',
  'content',
  'stage_tag',
  'options_json',
  'jump_target_chapter_id',
  'jump_note'
]

function lineChanged(prev: LineRow, next: Record<string, unknown>): boolean {
  return COMPARED.some((k) => prev[k] !== next[k])
}
