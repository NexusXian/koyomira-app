import { app, safeStorage } from 'electron'
import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { CloudUser } from '../../shared/cloud'

interface CloudFile {
  version: 1
  user: CloudUser | null
  /** Base64 safeStorage ciphertext; null when the session is not persisted. */
  refreshToken: string | null
  lastSyncAt: number | null
}

let memoryRefreshToken: string | null = null

function filePath(): string {
  return join(app.getPath('userData'), 'cloud.json')
}

function emptyFile(): CloudFile {
  return {
    version: 1,
    user: null,
    refreshToken: null,
    lastSyncAt: null
  }
}

function read(): CloudFile {
  const path = filePath()
  if (!existsSync(path)) return emptyFile()
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as Partial<CloudFile>
    return {
      version: 1,
      user: parseUser(parsed.user),
      refreshToken: typeof parsed.refreshToken === 'string' ? parsed.refreshToken : null,
      lastSyncAt:
        typeof parsed.lastSyncAt === 'number' && Number.isFinite(parsed.lastSyncAt)
          ? parsed.lastSyncAt
          : null
    }
  } catch {
    return emptyFile()
  }
}

function write(file: CloudFile): void {
  const path = filePath()
  const tmp = `${path}.tmp`
  writeFileSync(tmp, JSON.stringify(file, null, 2), { mode: 0o600 })
  renameSync(tmp, path)
  chmodSync(path, 0o600)
}

/** Older sessions and servers omit nickname and avatar, which then read as null. */
function parseUser(value: unknown): CloudUser | null {
  if (typeof value !== 'object' || !value) return null
  const { id, username, email, nickname, avatar } = value as Partial<CloudUser>
  if (typeof id !== 'number' || !Number.isInteger(id)) return null
  if (typeof username !== 'string' || typeof email !== 'string') return null
  return {
    id,
    username,
    email,
    nickname: typeof nickname === 'string' && nickname ? nickname : null,
    avatar: typeof avatar === 'string' && avatar ? avatar : null
  }
}

/** An http(s) origin with an optional path, without a trailing slash. */
function normalizeBaseUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const raw = value.trim()
  if (!raw) return null
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (url.username || url.password || url.search || url.hash) return null
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '')
}

const BASE_URL = (() => {
  const baseUrl = normalizeBaseUrl(import.meta.env.MAIN_VITE_CLOUD_BASE_URL)
  if (!baseUrl) throw new Error('MAIN_VITE_CLOUD_BASE_URL is not configured')
  return baseUrl
})()

export function getBaseUrl(): string {
  return BASE_URL
}

export function getUser(): CloudUser | null {
  return read().user
}

export function setUser(user: CloudUser): void {
  write({ ...read(), user })
}

export function getLastSyncAt(): number | null {
  return read().lastSyncAt
}

export function setLastSyncAt(value: number): void {
  write({ ...read(), lastSyncAt: value })
}

export function getRefreshToken(): string | null {
  if (memoryRefreshToken) return memoryRefreshToken
  const file = read()
  if (!file.refreshToken) return null
  if (!safeStorage.isEncryptionAvailable()) return null
  try {
    const token = safeStorage.decryptString(Buffer.from(file.refreshToken, 'base64'))
    memoryRefreshToken = token || null
    return memoryRefreshToken
  } catch {
    return null
  }
}

export function setSession(user: CloudUser, refreshToken: string | null): void {
  const file = read()
  memoryRefreshToken = refreshToken
  let encrypted: string | null = null
  try {
    if (refreshToken && safeStorage.isEncryptionAvailable()) {
      encrypted = safeStorage.encryptString(refreshToken).toString('base64')
    }
  } catch {
    encrypted = null
  }
  write({ ...file, user, refreshToken: encrypted })
}

export function clearSession(): void {
  memoryRefreshToken = null
  write({ ...read(), user: null, refreshToken: null, lastSyncAt: null })
}
