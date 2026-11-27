import { app } from 'electron'
import { mkdirSync, readdirSync, statSync, unlinkSync } from 'fs'
import { join } from 'path'
import { getDb } from './db/client'

const INTERVAL_MS = 15 * 60 * 1000
const KEEP = 20
const PREFIX = 'koyomira-'

let timer: NodeJS.Timeout | null = null
let running = false

function backupDir(): string {
  return join(app.getPath('userData'), 'backups')
}

/** Copies the whole database, then drops the oldest copies beyond `KEEP`. */
export async function runBackup(): Promise<void> {
  if (running) return
  running = true
  try {
    const dir = backupDir()
    mkdirSync(dir, { recursive: true })
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    await getDb().backup(join(dir, `${PREFIX}${stamp}.db`))
    const files = readdirSync(dir)
      .filter((name) => name.startsWith(PREFIX) && name.endsWith('.db'))
      .map((name) => ({ name, time: statSync(join(dir, name)).mtimeMs }))
      .sort((a, b) => b.time - a.time)
    for (const file of files.slice(KEEP)) unlinkSync(join(dir, file.name))
  } catch (err) {
    console.error('[backup]', err)
  } finally {
    running = false
  }
}

export function startAutoBackup(): void {
  timer ??= setInterval(() => void runBackup(), INTERVAL_MS)
  // Give the window a moment to appear before copying the database.
  setTimeout(() => void runBackup(), 5000)
}

export function stopAutoBackup(): void {
  if (timer) clearInterval(timer)
  timer = null
}
