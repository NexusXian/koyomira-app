import { getDb } from '../db/client'
import type { Chapter, ScriptLine, ScriptLineDraft } from '../../shared/types'
import { countWords } from '../../shared/wordCount'
import { getChapter, touchProject } from './chapter.service'
import { toLine, type LineRow } from './rows'
import { recordDailyWords } from './stats.service'

/** Every line of the project, ordered by scene then position; used by the flow chart. */
export function listProjectLines(projectId: string): ScriptLine[] {
  const rows = getDb()
    .prepare(
      `SELECT l.* FROM script_lines l JOIN chapters c ON c.id = l.chapter_id
       WHERE c.project_id = ? ORDER BY l.chapter_id, l.order_index`
    )
    .all(projectId) as LineRow[]
  return rows.map(toLine)
}

export function listLines(chapterId: string): ScriptLine[] {
  const rows = getDb()
    .prepare('SELECT * FROM script_lines WHERE chapter_id = ? ORDER BY order_index')
    .all(chapterId) as LineRow[]
  return rows.map(toLine)
}

/** Rejects speakers, jump targets and variables that belong to another project. */
export function validateDrafts(projectId: string, drafts: readonly ScriptLineDraft[]): void {
  const db = getDb()
  const characterIds = new Set(
    (
      db.prepare('SELECT id FROM characters WHERE project_id = ?').all(projectId) as {
        id: string
      }[]
    ).map((r) => r.id)
  )
  for (const d of drafts) {
    if (d.characterId && !characterIds.has(d.characterId)) {
      throw new Error(`Character ${d.characterId} does not belong to this project`)
    }
  }

  // Targets and variables may dangle (deleted later; the UI flags them) but never point elsewhere.
  const foreignChapter = db.prepare(
    "SELECT 1 FROM chapters WHERE id = ? AND (project_id != ? OR kind != 'scene')"
  )
  const foreignVariable = db.prepare('SELECT 1 FROM variables WHERE id = ? AND project_id != ?')
  for (const d of drafts) {
    const targets = [d.jumpTargetChapterId, ...(d.options ?? []).map((o) => o.targetChapterId)]
    for (const target of targets) {
      if (target && foreignChapter.get(target, projectId)) {
        throw new Error(`Jump target ${target} is not a scene of this project`)
      }
    }
    const rules = [
      ...(d.conditions ?? []),
      ...(d.effects ?? []),
      ...(d.options ?? []).flatMap((o) => [...(o.conditions ?? []), ...(o.effects ?? [])])
    ]
    for (const rule of rules) {
      if (foreignVariable.get(rule.variableId, projectId)) {
        throw new Error(`Variable ${rule.variableId} does not belong to this project`)
      }
    }
  }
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

  validateDrafts(chapter.projectId, drafts)

  const owner = db.prepare('SELECT chapter_id FROM script_lines WHERE id = ?')
  const insert = db.prepare(
    `INSERT INTO script_lines (id, chapter_id, order_index, type, character_id, monologue,
       narration, emotion_label, content, stage_tag, options_json, jump_target_chapter_id, jump_note,
       conditions_json, effects_json, created_at, updated_at, version)
     VALUES (@id, @chapter_id, @order_index, @type, @character_id, @monologue,
       @narration, @emotion_label, @content, @stage_tag, @options_json, @jump_target_chapter_id, @jump_note,
       @conditions_json, @effects_json, @created_at, @updated_at, 1)`
  )
  const update = db.prepare(
    `UPDATE script_lines SET order_index = @order_index, type = @type, character_id = @character_id,
       monologue = @monologue, narration = @narration, emotion_label = @emotion_label,
       content = @content, stage_tag = @stage_tag,
       options_json = @options_json, jump_target_chapter_id = @jump_target_chapter_id,
       jump_note = @jump_note, conditions_json = @conditions_json, effects_json = @effects_json,
       updated_at = @updated_at, version = version + 1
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
        narration: d.type === 'dialogue' && !d.characterId && d.narration ? 1 : 0,
        emotion_label: d.emotionLabel ?? null,
        content: d.content,
        stage_tag: d.stageTag ?? null,
        options_json: d.options ? JSON.stringify(d.options) : null,
        jump_target_chapter_id: d.jumpTargetChapterId ?? null,
        jump_note: d.jumpNote ?? null,
        conditions_json: d.conditions?.length ? JSON.stringify(d.conditions) : null,
        effects_json: d.effects?.length ? JSON.stringify(d.effects) : null,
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

    const words = countWords(drafts)
    db.prepare(
      `UPDATE chapters SET word_count = ?, updated_at = ?, version = version + 1 WHERE id = ?`
    ).run(words, now, chapterId)
    // The day's tally follows what a save adds or removes, not the scene's current size.
    recordDailyWords(chapter.projectId, words - chapter.wordCount)
    touchProject(chapter.projectId, now)
  })()

  return getChapter(chapterId)
}

const COMPARED: Array<keyof LineRow> = [
  'order_index',
  'type',
  'character_id',
  'monologue',
  'narration',
  'emotion_label',
  'content',
  'stage_tag',
  'options_json',
  'jump_target_chapter_id',
  'jump_note',
  'conditions_json',
  'effects_json'
]

function lineChanged(prev: LineRow, next: Record<string, unknown>): boolean {
  return COMPARED.some((k) => prev[k] !== next[k])
}
