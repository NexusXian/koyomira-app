import Database from 'better-sqlite3'
import { app } from 'electron'
import { join } from 'path'
import { migrations } from './schema'

let db: Database.Database | null = null
let locked = false

export function getDb(): Database.Database {
  if (locked) throw new Error('Database is locked while a backup is restored')
  if (!db) throw new Error('Database is not initialized')
  return db
}

/** Rejects database access while files are swapped during a restore. */
export function lockDb(): void {
  locked = true
}

export function unlockDb(): void {
  locked = false
}

export function initDb(): void {
  db = new Database(join(app.getPath('userData'), 'koyomira.db'))
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  migrate(db)
}

export function closeDb(): void {
  db?.close()
  db = null
}

function migrate(conn: Database.Database): void {
  const current = conn.pragma('user_version', { simple: true }) as number
  for (let v = current; v < migrations.length; v++) {
    conn.transaction(() => {
      conn.exec(migrations[v])
      conn.pragma(`user_version = ${v + 1}`)
    })()
  }
}
