import { BrowserWindow, Menu, type MenuItemConstructorOptions } from 'electron'
import { IPC, type MenuCommand } from '../shared/api'
import { translate } from '../shared/messages'
import { getSettings } from './settings'

const send = (command: MenuCommand) => (): void => {
  const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
  win?.webContents.send(IPC.menuCommand, command)
}

/** Rebuilt whenever the interface language changes. */
export function buildMenu(): void {
  const lang = getSettings().language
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
          accelerator: 'CmdOrCtrl+S',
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
    { role: 'editMenu' },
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
        { role: 'togglefullscreen' }
      ]
    },
    { role: 'windowMenu' }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}
