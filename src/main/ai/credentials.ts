import { app, safeStorage } from 'electron'
import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { join } from 'path'
import { AIServiceError } from './errors'

interface VaultFile {
  version: 1
  entries: Record<string, string>
}

/** Encrypted API keys live beside settings.json, never in the database or exports. */
function vaultPath(): string {
  return join(app.getPath('userData'), 'ai-credentials.json')
}

function unavailableReason(): string | null {
  if (!safeStorage.isEncryptionAvailable()) {
    return 'This system does not provide secure credential storage.'
  }
  if (process.platform === 'linux') {
    try {
      if (safeStorage.getSelectedStorageBackend() === 'basic_text') {
        return 'The Linux keyring is unavailable, so credentials cannot be stored securely.'
      }
    } catch {
      return 'The Linux keyring could not be checked.'
    }
  }
  return null
}

function assertAvailable(): void {
  const reason = unavailableReason()
  if (reason) throw new AIServiceError('CREDENTIAL_STORAGE_FAILED', reason)
}

function readVault(): VaultFile {
  const path = vaultPath()
  if (!existsSync(path)) return { version: 1, entries: {} }
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as Partial<VaultFile>
    if (
      parsed.version !== 1 ||
      typeof parsed.entries !== 'object' ||
      !parsed.entries ||
      Array.isArray(parsed.entries)
    ) {
      throw new Error('Unexpected credential file format')
    }
    return { version: 1, entries: { ...parsed.entries } }
  } catch (error) {
    throw new AIServiceError(
      'CREDENTIAL_STORAGE_FAILED',
      'The credential file could not be read.',
      { cause: error }
    )
  }
}

function writeVault(vault: VaultFile): void {
  const path = vaultPath()
  const tmp = `${path}.tmp`
  try {
    writeFileSync(tmp, JSON.stringify(vault), { mode: 0o600 })
    renameSync(tmp, path)
    chmodSync(path, 0o600)
  } catch (error) {
    throw new AIServiceError(
      'CREDENTIAL_STORAGE_FAILED',
      'The credential file could not be written.',
      { cause: error }
    )
  }
}

export function hasCredential(id: string): boolean {
  return Boolean(readVault().entries[id])
}

export function saveCredential(id: string, apiKey: string): void {
  const key = apiKey.trim()
  if (!key) {
    deleteCredential(id)
    return
  }
  assertAvailable()
  const encrypted = safeStorage.encryptString(key).toString('base64')
  const vault = readVault()
  vault.entries[id] = encrypted
  writeVault(vault)
}

export function getCredential(id: string): string | null {
  const encrypted = readVault().entries[id]
  if (!encrypted) return null
  assertAvailable()
  try {
    const key = safeStorage.decryptString(Buffer.from(encrypted, 'base64')).trim()
    return key || null
  } catch (error) {
    throw new AIServiceError(
      'CREDENTIAL_STORAGE_FAILED',
      'The saved API key could not be decrypted.',
      { cause: error }
    )
  }
}

export function deleteCredential(id: string): void {
  const vault = readVault()
  if (!(id in vault.entries)) return
  delete vault.entries[id]
  writeVault(vault)
}
