import { randomUUID } from 'crypto'
import { getDb } from '../db/client'
import type {
  ChoiceOption,
  Condition,
  Effect,
  ScriptLineDraft,
  Variable,
  VariableInput
} from '../../shared/types'
import { touchProject } from './chapter.service'
import { toVariable, type LineRow, type VariableRow } from './rows'
import { cleanBranchSceneLines } from './branchData.service'

export function listVariables(projectId: string): Variable[] {
  const rows = getDb()
    .prepare('SELECT * FROM variables WHERE project_id = ? ORDER BY order_index')
    .all(projectId) as VariableRow[]
  return rows.map(toVariable)
}

export function getVariable(id: string): Variable {
  const row = getDb().prepare('SELECT * FROM variables WHERE id = ?').get(id) as
    VariableRow | undefined
  if (!row) throw new Error(`Variable not found: ${id}`)
  return toVariable(row)
}

function assertUniqueName(projectId: string, name: string, exceptId?: string): void {
  const clash = getDb()
    .prepare('SELECT id FROM variables WHERE project_id = ? AND name = ? AND id IS NOT ?')
    .get(projectId, name, exceptId ?? null)
  if (clash) throw new Error(`A variable named "${name}" already exists`)
}

const storedDefault = (input: VariableInput): number => Number(input.defaultValue)

export function createVariable(
  projectId: string,
  input: VariableInput,
  id: string = randomUUID()
): Variable {
  const db = getDb()
  assertUniqueName(projectId, input.name)
  const now = Date.now()
  db.transaction(() => {
    const { next } = db
      .prepare(
        'SELECT COALESCE(MAX(order_index), -1) + 1 AS next FROM variables WHERE project_id = ?'
      )
      .get(projectId) as { next: number }
    db.prepare(
      `INSERT INTO variables (id, project_id, name, type, default_value, description, order_index,
         created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      projectId,
      input.name,
      input.type,
      storedDefault(input),
      input.description ?? null,
      next,
      now,
      now
    )
    touchProject(projectId, now)
  })()
  return getVariable(id)
}

export function updateVariable(id: string, input: VariableInput): Variable {
  const current = getVariable(id)
  if (input.type !== current.type) {
    // Existing conditions and effects were written for the old type.
    throw new Error('The type of an existing variable cannot be changed')
  }
  assertUniqueName(current.projectId, input.name, id)
  const now = Date.now()
  getDb()
    .prepare(
      `UPDATE variables SET name = ?, default_value = ?, description = ?, updated_at = ?,
         version = version + 1
       WHERE id = ?`
    )
    .run(input.name, storedDefault(input), input.description ?? null, now, id)
  touchProject(current.projectId, now)
  return getVariable(id)
}

/** Conditions and effects that used the variable are removed from every line. */
export function removeVariable(id: string): void {
  const current = getVariable(id)
  const db = getDb()
  const now = Date.now()
  const keep = <T extends Condition | Effect>(rules: T[] | undefined): T[] | undefined => {
    const kept = rules?.filter((r) => r.variableId !== id)
    return kept?.length ? kept : undefined
  }
  const json = (value: unknown[] | undefined): string | null =>
    value?.length ? JSON.stringify(value) : null

  db.transaction(() => {
    const rows = db
      .prepare(
        `SELECT l.* FROM script_lines l JOIN chapters c ON c.id = l.chapter_id
         WHERE c.project_id = ? AND (l.conditions_json LIKE ? OR l.effects_json LIKE ?
           OR l.options_json LIKE ?)`
      )
      .all(current.projectId, `%${id}%`, `%${id}%`, `%${id}%`) as LineRow[]
    const update = db.prepare(
      `UPDATE script_lines SET conditions_json = ?, effects_json = ?, options_json = ?,
         updated_at = ?, version = version + 1
       WHERE id = ?`
    )
    for (const row of rows) {
      const options = row.options_json
        ? (JSON.parse(row.options_json) as ChoiceOption[]).map((o) => ({
            ...o,
            conditions: keep(o.conditions),
            effects: keep(o.effects)
          }))
        : undefined
      update.run(
        json(keep(row.conditions_json ? (JSON.parse(row.conditions_json) as Condition[]) : [])),
        json(keep(row.effects_json ? (JSON.parse(row.effects_json) as Effect[]) : [])),
        options ? JSON.stringify(options) : null,
        now,
        row.id
      )
    }
    cleanBranchSceneLines(current.projectId, (line: ScriptLineDraft): ScriptLineDraft => ({
      ...line,
      conditions: keep(line.conditions),
      effects: keep(line.effects),
      options: line.options?.map((option) => ({
        ...option,
        conditions: keep(option.conditions),
        effects: keep(option.effects)
      }))
    }))
    db.prepare('DELETE FROM variables WHERE id = ?').run(id)
    touchProject(current.projectId, now)
  })()
}
