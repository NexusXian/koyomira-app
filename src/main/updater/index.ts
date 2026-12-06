import { app, BrowserWindow, type WebContents } from 'electron'
import { autoUpdater, type ProgressInfo } from 'electron-updater'
import { IPC } from '../../shared/api'
import type { UpdateChannel, UpdateError, UpdateState } from '../../shared/updater'
import { requestFlush } from '../flush'
import { getSettings } from '../settings'
import { checkForUpdate } from './client'

const INITIAL_DELAY_MS = 10_000
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000
const INSTALL_FLUSH_TIMEOUT_MS = 10_000

const logger = {
  info: (message: string): void => console.info('[updater]', message),
  warn: (message: string): void => console.warn('[updater]', message),
  error: (message: string): void => console.error('[updater]', message)
}

function initialState(): UpdateState {
  return {
    status: 'idle',
    currentVersion: app.getVersion(),
    latestVersion: null,
    releaseNotes: null,
    forceUpdate: false,
    progress: null,
    error: null
  }
}

let state = initialState()
/** The feed from the last check offers a newer version. */
let feedHasUpdate = false
let downloaded = false
/** The user asked for the running check, so a failure is shown instead of passed over. */
let manual = true
/** State before the running check, put back when the check fails. */
let beforeCheck: UpdateState | null = null
/** Channel the current state was found on; null while nothing was found. */
let stateChannel: UpdateChannel | null = null
let initialTimer: NodeJS.Timeout | null = null
let intervalTimer: NodeJS.Timeout | null = null

const busy = (): boolean =>
  state.status === 'checking' ||
  state.status === 'downloading' ||
  state.status === 'waiting-for-save' ||
  state.status === 'installing'

/** Only an AppImage can replace itself on Linux. */
const supported = (): boolean =>
  app.isPackaged && (process.platform !== 'linux' || Boolean(process.env['APPIMAGE']))

function update(patch: Partial<UpdateState>): void {
  state = { ...state, ...patch }
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(IPC.updaterEvent, state)
  }
}

function fail(error: UpdateError): void {
  const previous = beforeCheck
  beforeCheck = null
  // An update that is only waiting to be downloaded or installed stays offered.
  if (previous?.status === 'available' || previous?.status === 'downloaded') {
    update(previous)
  } else {
    update({ status: manual ? 'error' : 'idle', error: manual ? error : null, progress: null })
  }
}

function noneAvailable(): void {
  beforeCheck = null
  feedHasUpdate = false
  downloaded = false
  update({ status: 'not-available', latestVersion: null, releaseNotes: null, forceUpdate: false })
}

export function getUpdateState(): UpdateState {
  return { ...state }
}

export async function checkForUpdates(automatic: boolean): Promise<void> {
  if (busy() || (automatic && (state.status === 'downloaded' || !supported()))) return
  manual = !automatic
  beforeCheck = state
  stateChannel = getSettings().updateChannel
  if (!supported()) {
    fail('unsupported')
    return
  }
  update({ status: 'checking', progress: null, error: null })
  try {
    const result = await checkForUpdate({
      version: app.getVersion(),
      platform: process.platform,
      arch: process.arch,
      channel: stateChannel
    })
    if (!result.has_update) {
      noneAvailable()
      return
    }
    autoUpdater.setFeedURL({ provider: 'generic', url: result.updateUrl })
    // electron-updater reports a failure through its error event before rejecting.
    const found = await autoUpdater.checkForUpdates().catch(() => null)
    if (state.status !== 'checking') return
    if (!found?.isUpdateAvailable) {
      noneAvailable()
      return
    }
    beforeCheck = null
    feedHasUpdate = true
    downloaded = false
    const notes = found.updateInfo.releaseNotes
    update({
      status: 'available',
      latestVersion: found.updateInfo.version,
      releaseNotes: result.releaseNotes ?? (typeof notes === 'string' ? notes : null),
      forceUpdate: result.forceUpdate
    })
  } catch (err) {
    console.error('[updater]', err)
    fail('check-failed')
  }
}

export function downloadUpdate(): void {
  if (!feedHasUpdate || downloaded || state.status === 'downloading') return
  update({
    status: 'downloading',
    progress: { percent: 0, transferred: 0, total: 0, bytesPerSecond: 0 },
    error: null
  })
  void autoUpdater.downloadUpdate().catch(() => undefined)
}

export async function installUpdate(contents: WebContents): Promise<void> {
  if (!downloaded || state.status === 'waiting-for-save' || state.status === 'installing') return
  update({ status: 'waiting-for-save', error: null })
  // The installer starts before the app quits, so every edit has to be on disk by then.
  if (!(await requestFlush(contents, INSTALL_FLUSH_TIMEOUT_MS))) {
    update({ status: 'error', error: 'save-failed' })
    return
  }
  update({ status: 'installing' })
  autoUpdater.quitAndInstall()
}

/** True while an update install is quitting the app; the window then closes without a save prompt. */
export function isInstallingUpdate(): boolean {
  return state.status === 'installing'
}

export function startUpdater(): void {
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.allowDowngrade = false
  autoUpdater.logger = logger
  autoUpdater.on('download-progress', (progress: ProgressInfo) => {
    if (state.status !== 'downloading') return
    update({
      progress: {
        percent: progress.percent,
        transferred: progress.transferred,
        total: progress.total,
        bytesPerSecond: progress.bytesPerSecond
      }
    })
  })
  autoUpdater.on('update-downloaded', () => {
    if (state.status !== 'downloading') return
    downloaded = true
    update({ status: 'downloaded', progress: null })
  })
  autoUpdater.on('error', (err: Error) => {
    console.error('[updater]', err)
    if (state.status === 'checking') fail('check-failed')
    else if (state.status === 'downloading') {
      update({ status: 'error', error: 'download-failed', progress: null })
    } else if (state.status === 'installing') {
      update({ status: 'error', error: 'install-failed' })
    }
  })
  if (!supported()) return
  initialTimer = setTimeout(() => void checkForUpdates(true), INITIAL_DELAY_MS)
  intervalTimer = setInterval(() => void checkForUpdates(true), CHECK_INTERVAL_MS)
}

export function stopUpdater(): void {
  if (initialTimer) clearTimeout(initialTimer)
  if (intervalTimer) clearInterval(intervalTimer)
  initialTimer = null
  intervalTimer = null
}

/** Drops an update that was found on a channel the user no longer follows. */
export function syncUpdaterSettings(): void {
  if (stateChannel === null || stateChannel === getSettings().updateChannel || busy()) return
  stateChannel = null
  feedHasUpdate = false
  downloaded = false
  update(initialState())
}
