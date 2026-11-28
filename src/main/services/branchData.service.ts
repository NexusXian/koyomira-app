import { getDb } from '../db/client'
import type { ScriptLineDraft } from '../../shared/types'

interface BranchSceneJsonRow {
  id: string
  base_lines_json: string
  lines_json: string
}

/**
 * Applies a project-wide line cleanup (deleted character or variable) to both the base and
 * current content of every branch scene, so branches stay valid without becoming dirty.
 */
export function cleanBranchSceneLines(
  projectId: string,
  update: (line: ScriptLineDraft) => ScriptLineDraft
): void {
  const db = getDb()
  const rows = db
    .prepare(
      `SELECT s.id, s.base_lines_json, s.lines_json
       FROM script_branch_scenes s JOIN script_branches b ON b.id = s.branch_id
       WHERE b.project_id = ?`
    )
    .all(projectId) as BranchSceneJsonRow[]
  if (rows.length === 0) return

  const write = db.prepare(
    `UPDATE script_branch_scenes SET base_lines_json = ?, lines_json = ?, updated_at = ?,
     version = version + 1 WHERE id = ?`
  )
  const now = Date.now()
  for (const row of rows) {
    const base = JSON.stringify((JSON.parse(row.base_lines_json) as ScriptLineDraft[]).map(update))
    const lines = JSON.stringify((JSON.parse(row.lines_json) as ScriptLineDraft[]).map(update))
    if (base !== row.base_lines_json || lines !== row.lines_json) {
      write.run(base, lines, now, row.id)
    }
  }
}
