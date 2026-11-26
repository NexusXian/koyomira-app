import { dialog, type BrowserWindow } from 'electron'
import { writeFile } from 'fs/promises'
import { translate } from '../shared/messages'
import type { ExportFormat, ExportOptions } from '../shared/types'
import { getSettings } from './settings'
import { buildExportDoc, serializeExport, type ExportLabels } from './services/export.service'
import { getProject } from './services/project.service'

const EXTENSIONS: Record<ExportFormat, string> = {
  txt: 'txt',
  markdown: 'md',
  html: 'html',
  json: 'json'
}

/** Resolves false when the user cancels the dialog. */
export async function exportScriptToFile(
  win: BrowserWindow | null,
  projectId: string,
  options: ExportOptions
): Promise<boolean> {
  const project = getProject(projectId)
  const language = getSettings().language
  const labels: ExportLabels = {
    language,
    narrator: translate(language, 'export.narrator'),
    stage: translate(language, 'line.stage'),
    choice: translate(language, 'line.choice'),
    jump: translate(language, 'line.jump'),
    set: translate(language, 'line.set'),
    monologue: translate(language, 'speaker.monologue')
  }
  // Built before the dialog opens, right after the renderer flushed.
  const content = serializeExport(buildExportDoc(projectId, options), options, labels, Date.now())
  const extension = EXTENSIONS[options.format]
  const saveOptions: Electron.SaveDialogOptions = {
    defaultPath: `${project.title.replace(/[/\\?%*:|"<>]/g, '_')}.${extension}`,
    filters: [
      { name: translate(language, `export.format.${options.format}`), extensions: [extension] }
    ]
  }
  const result = win
    ? await dialog.showSaveDialog(win, saveOptions)
    : await dialog.showSaveDialog(saveOptions)
  if (result.canceled || !result.filePath) return false
  await writeFile(result.filePath, content, 'utf8')
  return true
}
