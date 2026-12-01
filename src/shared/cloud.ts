export interface CloudUser {
  id: number
  username: string
  email: string
  /** Shown in place of the username; null when unset. */
  nickname: string | null
  /** A png/jpeg/webp data URL; null when unset. */
  avatar: string | null
}

export interface CloudProfileInput {
  nickname: string
  avatar: string | null
}

export type CloudConflictKind = 'bothChanged' | 'serverDeleted'

export interface CloudConflict {
  cloudId: string
  localId: string | null
  title: string
  kind: CloudConflictKind
  serverRevision: number
  localRevision: number
}

export interface CloudStatus {
  user: CloudUser | null
  baseUrl: string
  syncing: boolean
  lastSyncAt: number | null
  message: string | null
  error: string | null
  conflicts: CloudConflict[]
}

export interface CloudLoginInput {
  baseUrl: string
  account: string
  password: string
}

export interface CloudRegisterInput {
  baseUrl: string
  username: string
  email: string
  password: string
  confirmPassword: string
  code: string
}

export interface CloudConfigInput {
  baseUrl: string
}

export interface CloudActionResult {
  ok: boolean
  error?: string
}

export interface CloudSyncResult {
  ok: boolean
  error?: string
  pushed: number
  pulled: number
  removed: number
  conflicts: CloudConflict[]
  /** Local projects replaced by a pull; the renderer reloads if one is open. */
  pulledProjectIds: string[]
}

export interface CloudSettingsResult {
  ok: boolean
  error?: string
}

/** A server project state from the sync manifest. */
export interface CloudProjectState {
  project_id: string
  title: string
  revision: number
  format_version: number
  size_bytes: number
  updated_at: string
  deleted_at: string | null
}

export interface CloudPullData extends CloudProjectState {
  document: unknown
}

export interface CloudSettingsDocument {
  settings: unknown
  revision: number
  updated_at: string | null
}
