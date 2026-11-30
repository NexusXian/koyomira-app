import { app, ipcMain, shell, type WebContents } from 'electron'
import Database from 'better-sqlite3'
import { copyFileSync, mkdirSync, readdirSync, renameSync, statSync, unlinkSync } from 'fs'
import { basename, join } from 'path'
import { IPC, type BackupInfo, type BackupKind, type BackupStatus } from '../shared/api'
import { closeDb, getDb, initDb, lockDb, unlockDb } from './db/client'
import { getSettings } from './settings'

const INITIAL_DELAY_MS = 5000
const FLUSH_TIMEOUT_MS = 5000

const PREFIX: Record<BackupKind, string> = {
  auto: 'koyomira-auto-',
  manual: 'koyomira-manual-',
  before_restore: 'koyomira-before-restore-'
}

const LEGACY = /^koyomira-\d{4}-/

let timer: NodeJS.Timeout | null = null
let initialTimer: NodeJS.Timeout | null = null
let busy = false
let autoWasEnabled = false
let scheduledInterval: number | null = null
let scheduledRetention: number | null = null

function backupsDir(): string {
  return join(app.getPath('userData'), 'backups')
}

function kindOf(name: string): BackupKind | null {
  if (!name.endsWith('.db')) return null
  if (name.startsWith(PREFIX.manual)) return 'manual'
  if (name.startsWith(PREFIX.before_restore)) return 'before_restore'
  if (name.startsWith(PREFIX.auto) || LEGACY.test(name)) return 'auto'
  return null
}

export function listBackups(): BackupInfo[] {
  const dir = backupsDir()
  let names: string[]
  try {
    names = readdirSync(dir)
  } catch {
    return []
  }
  const backups: BackupInfo[] = []
  for (const name of names) {
    const kind = kindOf(name)
    if (!kind) continue
    try {
      const stat = statSync(join(dir, name))
      if (stat.isFile()) backups.push({ name, kind, createdAt: stat.mtimeMs, size: stat.size })
    } catch {
      // The file was removed while listing.
    }
  }
  return backups.sort((a, b) => b.createdAt - a.createdAt)
}

export function getBackupStatus(): BackupStatus {
  const backups = listBackups()
  return {
    total: backups.length,
    totalSize: backups.reduce((sum, backup) => sum + backup.size, 0),
    lastBackupAt: backups[0]?.createdAt ?? null,
    busy
  }
}

async function writeBackup(kind: BackupKind): Promise<BackupInfo> {
  const dir = backupsDir()
  mkdirSync(dir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const path = join(dir, `${PREFIX[kind]}${stamp}.db`)
  await getDb().backup(path)
  const stat = statSync(path)
  return { name: basename(path), kind, createdAt: stat.mtimeMs, size: stat.size }
}

function acquire(): void {
  if (busy) throw new Error('Another backup operation is in progress')
  busy = true
}

export async function createManualBackup(): Promise<BackupInfo> {
  acquire()
  try {
    const backup = await writeBackup('manual')
    pruneBackups()
    return backup
  } finally {
    busy = false
  }
}

export function removeBackup(name: string): void {
  removeBackups([name])
}

export function removeBackups(names: string[]): void {
  acquire()
  try {
    const unique = [...new Set(names)]
    const dir = backupsDir()
    const existing = new Set(listBackups().map((backup) => backup.name))
    for (const name of unique) {
      if (!existing.has(name)) throw new Error(`Backup not found: ${name}`)
    }
    for (const name of unique) unlinkSync(join(dir, name))
  } finally {
    busy = false
  }
}

function removeFile(file: string): void {
  try {
    unlinkSync(file)
  } catch {
    // Already gone.
  }
}

function pruneBackups(): void {
  const retention = getSettings().autoBackup.retentionCount
  const automatic = listBackups().filter((backup) => backup.kind !== 'manual')
  for (const backup of automatic.slice(retention)) {
    try {
      unlinkSync(join(backupsDir(), backup.name))
    } catch (err) {
      console.error('[backup]', err)
    }
  }
}

function verifyBackup(path: string): void {
  const conn = new Database(path, { readonly: true, fileMustExist: true })
  try {
    const rows = conn.pragma('integrity_check') as Array<Record<string, unknown>>
    const result = rows.length === 1 ? Object.values(rows[0])[0] : null
    if (result !== 'ok') throw new Error('Backup failed the integrity check')
  } finally {
    conn.close()
  }
}

function requestFlush(contents: WebContents): Promise<boolean> {
  if (contents.isDestroyed()) return Promise.resolve(false)
  return new Promise((resolve) => {
    let settled = false
    const onResult = (event: Electron.IpcMainEvent, ok: unknown): void => {
      if (event.sender === contents) finish(ok === true)
    }
    const finish = (ok: boolean): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      ipcMain.removeListener(IPC.flushResult, onResult)
      resolve(ok)
    }
    const timer = setTimeout(() => finish(false), FLUSH_TIMEOUT_MS)
    ipcMain.on(IPC.flushResult, onResult)
    contents.send(IPC.flushRequest)
  })
}

/** The original file is untouched until the swap, so a failure reopens it as-is. */
function reopenAfterFailure(): void {
  try {
    initDb()
  } catch (err) {
    console.error('[backup] could not reopen the database', err)
  }
  unlockDb()
}

export async function restoreBackup(contents: WebContents, name: string): Promise<void> {
  acquire()
  let locked = false
  let restarted = false
  try {
    const backup = listBackups().find((item) => item.name === name)
    if (!backup) throw new Error(`Backup not found: ${name}`)
    const source = join(backupsDir(), backup.name)

    if (!(await requestFlush(contents))) throw new Error('Pending edits could not be saved')

    await writeBackup('before_restore')
    verifyBackup(source)
    getDb().pragma('wal_checkpoint(TRUNCATE)')

    const dbPath = join(app.getPath('userData'), 'koyomira.db')
    const tmpPath = `${dbPath}.restore`

    lockDb()
    locked = true
    closeDb()

    try {
      removeFile(tmpPath)
      copyFileSync(source, tmpPath)
      removeFile(`${dbPath}-wal`)
      removeFile(`${dbPath}-shm`)
      renameSync(tmpPath, dbPath)
    } catch (err) {
      removeFile(tmpPath)
      reopenAfterFailure()
      locked = false
      throw err
    }

    pruneBackups()
    restarted = true
    setTimeout(() => {
      app.relaunch()
      app.exit(0)
    }, 150)
  } catch (err) {
    if (locked) {
      reopenAfterFailure()
    }
    throw err
  } finally {
    if (!restarted) busy = false
  }
}

export async function openBackupsFolder(): Promise<void> {
  const dir = backupsDir()
  mkdirSync(dir, { recursive: true })
  const error = await shell.openPath(dir)
  if (error) throw new Error(error)
}

async function runAutoBackup(): Promise<void> {
  if (busy) return
  busy = true
  try {
    await writeBackup('auto')
    pruneBackups()
  } catch (err) {
    console.error('[backup]', err)
  } finally {
    busy = false
  }
}

function schedule(runInitial: boolean): void {
  stopAutoBackup()
  const { autoBackup } = getSettings()
  autoWasEnabled = autoBackup.enabled
  scheduledInterval = autoBackup.enabled ? autoBackup.intervalMinutes : null
  scheduledRetention = autoBackup.retentionCount
  if (!autoBackup.enabled) return
  timer = setInterval(() => void runAutoBackup(), autoBackup.intervalMinutes * 60_000)
  if (runInitial) initialTimer = setTimeout(() => void runAutoBackup(), INITIAL_DELAY_MS)
}

export function startAutoBackup(): void {
  schedule(true)
}

/** Reschedules after a settings change; runs a delayed first backup when enabled again. */
export function syncAutoBackupSettings(): void {
  const wasEnabled = autoWasEnabled
  const { enabled, intervalMinutes, retentionCount } = getSettings().autoBackup
  if (enabled === wasEnabled && (!enabled || intervalMinutes === scheduledInterval)) {
    if (retentionCount !== scheduledRetention) {
      scheduledRetention = retentionCount
      if (!busy) pruneBackups()
    }
    return
  }
  schedule(enabled && !wasEnabled)
}

export function stopAutoBackup(): void {
  if (timer) clearInterval(timer)
  if (initialTimer) clearTimeout(initialTimer)
  timer = null
  initialTimer = null
}
