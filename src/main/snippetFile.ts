import { dialog, type BrowserWindow } from 'electron'
import { readFile, stat, writeFile } from 'fs/promises'
import { translate } from '../shared/messages'
import type { Snippet } from '../shared/types'
import { getProject } from './services/project.service'
import { exportSnippets, importSnippets } from './services/snippet.service'
import { getSettings } from './settings'

const MAX_FILE_BYTES = 50 * 1024 * 1024

const filters = (): Electron.FileFilter[] => [
  { name: translate(getSettings().language, 'snippet.filterName'), extensions: ['json'] }
]

/** Resolves false when the user cancels the dialog. */
export async function exportSnippetsToFile(
  win: BrowserWindow | null,
  projectId: string
): Promise<boolean> {
  const project = getProject(projectId)
  const options: Electron.SaveDialogOptions = {
    defaultPath: `${project.title.replace(/[/\\?%*:|"<>]/g, '_')}-snippets.json`,
    filters: filters()
  }
  const result = win
    ? await dialog.showSaveDialog(win, options)
    : await dialog.showSaveDialog(options)
  if (result.canceled || !result.filePath) return false
  await writeFile(result.filePath, exportSnippets(projectId), 'utf8')
  return true
}

/** Resolves the added snippets, or null when the user cancels. */
export async function importSnippetsFromFile(
  win: BrowserWindow | null,
  projectId: string
): Promise<Snippet[] | null> {
  const options: Electron.OpenDialogOptions = { properties: ['openFile'], filters: filters() }
  const result = win
    ? await dialog.showOpenDialog(win, options)
    : await dialog.showOpenDialog(options)
  const path = result.filePaths[0]
  if (result.canceled || !path) return null
  if ((await stat(path)).size > MAX_FILE_BYTES) throw new Error('Snippet file is too large')
  return importSnippets(projectId, await readFile(path, 'utf8'))
}
