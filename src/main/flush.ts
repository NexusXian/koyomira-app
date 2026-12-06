import { ipcMain, type WebContents } from 'electron'
import { IPC } from '../shared/api'

const FLUSH_TIMEOUT_MS = 5000

/** Asks the renderer to save pending edits; resolves false when it fails or does not answer in time. */
export function requestFlush(
  contents: WebContents,
  timeoutMs = FLUSH_TIMEOUT_MS
): Promise<boolean> {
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
    const timer = setTimeout(() => finish(false), timeoutMs)
    ipcMain.on(IPC.flushResult, onResult)
    contents.send(IPC.flushRequest)
  })
}
