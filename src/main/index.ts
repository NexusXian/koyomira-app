import { app, shell, BrowserWindow, dialog, ipcMain } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { IPC } from '../shared/api'
import { translate } from '../shared/messages'
import { getSettings, loadSettings } from './settings'
import { closeDb, initDb } from './db/client'
import { registerIpc } from './ipc'
import { buildMenu } from './menu'
import { markDirty, runAutoSnapshots, startAutoSnapshots, stopAutoSnapshots } from './autoSnapshot'
import { startAutoBackup, stopAutoBackup, syncAutoBackupSettings } from './backup'
import { restoreCloudSession } from './cloud/sync'
import { listSystemFonts } from './fonts'
import { isInstallingUpdate, startUpdater, stopUpdater, syncUpdaterSettings } from './updater'

// Keep the existing userData folder after the display name changed to Koyomira.
if (app.getPath('userData') === join(app.getPath('appData'), app.name)) {
  app.setPath('userData', join(app.getPath('appData'), 'koyomira-app'))
}
app.setName('Koyomira')

const FLUSH_TIMEOUT_MS = 5000

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 560,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    // macOS blurs the desktop behind transparent areas; other platforms get a CSS backdrop.
    ...(process.platform === 'darwin'
      ? {
          titleBarStyle: 'hiddenInset' as const,
          trafficLightPosition: { x: 16, y: 16 },
          vibrancy: 'sidebar' as const,
          visualEffectState: 'followWindow' as const,
          backgroundColor: '#00000000'
        }
      : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      zoomFactor: getSettings().uiScale
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  guardClose(mainWindow)

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
  void restoreCloudSession()
}

// Before closing, the renderer writes any pending debounced edits to the database.
// An update install is the exception: it has saved already, and its installer is running.
function guardClose(win: BrowserWindow): void {
  let closing = false
  win.on('close', (event) => {
    if (closing || isInstallingUpdate()) return
    event.preventDefault()

    const contents = win.webContents
    let settled = false
    const finish = (ok: boolean): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      ipcMain.removeListener(IPC.flushResult, onResult)
      if (!ok) {
        const { language } = getSettings()
        const choice = dialog.showMessageBoxSync(win, {
          type: 'warning',
          buttons: [translate(language, 'close.keepEditing'), translate(language, 'close.discard')],
          defaultId: 0,
          cancelId: 0,
          message: translate(language, 'close.unsaved')
        })
        if (choice === 0) return
      }
      closing = true
      win.close()
    }
    const onResult = (e: Electron.IpcMainEvent, ok: unknown): void => {
      if (e.sender === contents) finish(ok === true)
    }
    const timer = setTimeout(() => finish(false), FLUSH_TIMEOUT_MS)
    ipcMain.on(IPC.flushResult, onResult)
    contents.send(IPC.flushRequest)
  })
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.koyomira.app')

  app.on('browser-window-created', (_, window) => {
    // zoom: true lets Cmd/Ctrl+- reach the View menu's zoom items.
    optimizer.watchWindowShortcuts(window, { zoom: true })
  })

  loadSettings()
  initDb()
  registerIpc(markDirty, () => {
    buildMenu()
    syncAutoBackupSettings()
    syncUpdaterSettings()
  })
  buildMenu()
  startAutoSnapshots()
  startAutoBackup()
  startUpdater()
  // Scan fonts in the background so the settings picker opens instantly.
  void listSystemFonts()

  createWindow()

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('will-quit', () => {
  stopAutoSnapshots()
  stopAutoBackup()
  stopUpdater()
  runAutoSnapshots()
  closeDb()
})
