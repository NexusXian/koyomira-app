import { dialog, type BrowserWindow } from 'electron'
import { readFile, stat, writeFile } from 'fs/promises'
import { translate } from '../shared/messages'
import type { Project } from '../shared/types'
import { getSettings } from './settings'
import { getProject } from './services/project.service'
import {
  PROJECT_FILE_EXTENSION,
  exportProject,
  importProject
} from './services/projectFile.service'

const MAX_FILE_BYTES = 500 * 1024 * 1024

const filters = (): Electron.FileFilter[] => [
  {
    name: translate(getSettings().language, 'file.filterName'),
    extensions: [PROJECT_FILE_EXTENSION]
  }
]

/** Resolves false when the user cancels the dialog. */
export async function exportProjectToFile(
  win: BrowserWindow | null,
  projectId: string
): Promise<boolean> {
  const project = getProject(projectId)
  const options: Electron.SaveDialogOptions = {
    defaultPath: `${project.title.replace(/[/\\?%*:|"<>]/g, '_')}.${PROJECT_FILE_EXTENSION}`,
    filters: filters()
  }
  const result = win
    ? await dialog.showSaveDialog(win, options)
    : await dialog.showSaveDialog(options)
  if (result.canceled || !result.filePath) return false
  await writeFile(result.filePath, exportProject(projectId), 'utf8')
  return true
}

/** Resolves null when the user cancels the dialog. */
export async function importProjectFromFile(win: BrowserWindow | null): Promise<Project | null> {
  const options: Electron.OpenDialogOptions = { properties: ['openFile'], filters: filters() }
  const result = win
    ? await dialog.showOpenDialog(win, options)
    : await dialog.showOpenDialog(options)
  const path = result.filePaths[0]
  if (result.canceled || !path) return null
  if ((await stat(path)).size > MAX_FILE_BYTES) throw new Error('Project file is too large')
  return importProject(await readFile(path, 'utf8'))
}
