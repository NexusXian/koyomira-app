import { BrowserWindow, dialog } from 'electron'
import { mkdtemp, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { translate } from '../shared/messages'
import type { ExportFormat, ExportOptions } from '../shared/types'
import { getSettings } from './settings'
import { buildExportDoc, serializeExport, type ExportLabels } from './services/export.service'
import { serializeDocx } from './services/export/docx'
import { serializeHtml } from './services/export/html'
import { getProject } from './services/project.service'
import type { ExportDoc } from './services/export/model'

const EXTENSIONS: Record<ExportFormat, string> = {
  txt: 'txt',
  markdown: 'md',
  html: 'html',
  json: 'json',
  pdf: 'pdf',
  docx: 'docx'
}

/** Prints the same HTML the HTML export writes, in a hidden window. */
async function renderPdf(html: string): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), 'koyomira-pdf-'))
  const file = join(dir, 'export.html')
  try {
    await writeFile(file, html, 'utf8')
    const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true } })
    try {
      await win.loadFile(file)
      return await win.webContents.printToPDF({ printBackground: true, pageSize: 'A4' })
    } finally {
      win.destroy()
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

async function render(
  doc: ExportDoc,
  options: ExportOptions,
  labels: ExportLabels
): Promise<Buffer | string> {
  if (options.format === 'pdf') return renderPdf(serializeHtml(doc, options, labels))
  if (options.format === 'docx') return serializeDocx(doc, options, labels)
  return serializeExport(doc, options, labels, Date.now())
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
  const doc = buildExportDoc(projectId, options)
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
  const content = await render(doc, options, labels)
  if (typeof content === 'string') await writeFile(result.filePath, content, 'utf8')
  else await writeFile(result.filePath, content)
  return true
}
