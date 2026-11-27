import { BrowserWindow, Menu, type MenuItemConstructorOptions } from 'electron'
import { IPC, type MenuCommand } from '../shared/api'
import { translate } from '../shared/messages'
import { getSettings } from './settings'

const send = (command: MenuCommand) => (): void => {
  const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
  win?.webContents.send(IPC.menuCommand, command)
}

/** Rebuilt whenever the interface language or a shortcut changes. */
export function buildMenu(): void {
  const lang = getSettings().language
  const { shortcuts } = getSettings()
  const isMac = process.platform === 'darwin'
  const template: MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' as const }] : []),
    {
      label: translate(lang, 'menu.file'),
      submenu: [
        {
          label: translate(lang, 'menu.newProject'),
          accelerator: 'CmdOrCtrl+N',
          click: send('newProject')
        },
        {
          label: translate(lang, 'menu.importProject'),
          accelerator: 'CmdOrCtrl+O',
          click: send('importProject')
        },
        { type: 'separator' },
        {
          label: translate(lang, 'menu.save'),
          accelerator: shortcuts.save,
          click: send('save')
        },
        {
          label: translate(lang, 'menu.exportProject'),
          accelerator: 'CmdOrCtrl+Shift+S',
          click: send('exportProject')
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' }
      ]
    },
    {
      // Undo and redo go to the renderer, which routes them to the script's own history.
      label: translate(lang, 'menu.edit'),
      submenu: [
        {
          label: translate(lang, 'menu.undo'),
          accelerator: shortcuts.undo,
          click: send('undo')
        },
        {
          label: translate(lang, 'menu.redo'),
          accelerator: shortcuts.redo,
          click: send('redo')
        },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
        { type: 'separator' },
        {
          label: translate(lang, 'menu.find'),
          accelerator: shortcuts.find,
          click: send('find')
        }
      ]
    },
    {
      // Zoom goes through the renderer so it is saved in settings like the Settings page does.
      label: translate(lang, 'menu.view'),
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        {
          label: translate(lang, 'menu.zoomReset'),
          accelerator: 'CmdOrCtrl+0',
          click: send('zoomReset')
        },
        {
          label: translate(lang, 'menu.zoomIn'),
          accelerator: 'CmdOrCtrl+=',
          click: send('zoomIn')
        },
        {
          label: translate(lang, 'menu.zoomOut'),
          accelerator: 'CmdOrCtrl+-',
          click: send('zoomOut')
        },
        { type: 'separator' },
        {
          label: translate(lang, 'menu.focusMode'),
          accelerator: 'CmdOrCtrl+Shift+F',
          click: send('focusMode')
        },
        {
          label: translate(lang, 'menu.commandPalette'),
          accelerator: 'CmdOrCtrl+K',
          click: send('commandPalette')
        },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    { role: 'windowMenu' }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}
