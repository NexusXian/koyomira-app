export type UpdateChannel = 'stable' | 'beta'

export const UPDATE_CHANNELS: readonly UpdateChannel[] = ['stable', 'beta']

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'waiting-for-save'
  | 'installing'
  | 'error'

/** The step that failed; it decides which action the UI offers again. */
export type UpdateError =
  'unsupported' | 'check-failed' | 'download-failed' | 'save-failed' | 'install-failed'

export interface UpdateProgress {
  percent: number
  transferred: number
  total: number
  bytesPerSecond: number
}

export interface UpdateState {
  status: UpdateStatus
  currentVersion: string
  /** Version offered by the last check; null when none is. */
  latestVersion: string | null
  releaseNotes: string | null
  /** The server no longer supports the running version. */
  forceUpdate: boolean
  progress: UpdateProgress | null
  error: UpdateError | null
}
