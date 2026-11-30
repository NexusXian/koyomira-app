import { randomUUID } from 'crypto'
import { getDb } from '../db/client'
import type { Character, CharacterInput } from '../../shared/types'
import { touchProject } from './chapter.service'
import { toCharacter, type CharacterRow } from './rows'
import { forgetCharacter } from './thread.service'
import { cleanBranchSceneLines } from './branchData.service'

export function listCharacters(projectId: string): Character[] {
  const rows = getDb()
    .prepare('SELECT * FROM characters WHERE project_id = ? ORDER BY order_index')
    .all(projectId) as CharacterRow[]
  return rows.map(toCharacter)
}

export function getCharacter(id: string): Character {
  const row = getDb().prepare('SELECT * FROM characters WHERE id = ?').get(id) as
    CharacterRow | undefined
  if (!row) throw new Error(`Character not found: ${id}`)
  return toCharacter(row)
}

export function createCharacter(
  projectId: string,
  input: CharacterInput,
  id: string = randomUUID()
): Character {
  const db = getDb()
  const now = Date.now()
  db.transaction(() => {
    const { next } = db
      .prepare(
        'SELECT COALESCE(MAX(order_index), -1) + 1 AS next FROM characters WHERE project_id = ?'
      )
      .get(projectId) as { next: number }
    db.prepare(
      `INSERT INTO characters (id, project_id, name, first_person, speech_style, profile, color,
         avatar, order_index, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      projectId,
      input.name,
      input.firstPerson ?? null,
      input.speechStyle ?? null,
      input.profile ?? null,
      input.color,
      input.avatar ?? null,
      next,
      now,
      now
    )
    touchProject(projectId, now)
  })()
  return getCharacter(id)
}

export function updateCharacter(id: string, input: CharacterInput): Character {
  const current = getCharacter(id)
  const now = Date.now()
  getDb()
    .prepare(
      `UPDATE characters SET name = ?, first_person = ?, speech_style = ?, profile = ?, color = ?,
         avatar = ?, updated_at = ?, version = version + 1
       WHERE id = ?`
    )
    .run(
      input.name,
      input.firstPerson ?? null,
      input.speechStyle ?? null,
      input.profile ?? null,
      input.color,
      input.avatar ?? null,
      now,
      id
    )
  touchProject(current.projectId, now)
  return getCharacter(id)
}

/** Lines that referenced the character become speakerless dialogue. */
export function removeCharacter(id: string): void {
  const current = getCharacter(id)
  const db = getDb()
  const now = Date.now()
  db.transaction(() => {
    db.prepare(
      `UPDATE script_lines SET character_id = NULL, monologue = 0, updated_at = ?, version = version + 1
       WHERE character_id = ?`
    ).run(now, id)
    cleanBranchSceneLines(current.projectId, (line) =>
      line.characterId === id ? { ...line, characterId: null, monologue: false } : line
    )
    db.prepare('DELETE FROM characters WHERE id = ?').run(id)
    forgetCharacter(current.projectId, id, now)
    touchProject(current.projectId, now)
  })()
}
