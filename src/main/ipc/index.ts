import { BrowserWindow, ipcMain } from 'electron'
import { IPC } from '../../shared/api'
import type { MoveDirection } from '../../shared/types'
import {
  createChapter,
  listChapters,
  moveChapter,
  removeChapter,
  updateChapter
} from '../services/chapter.service'
import {
  createCharacter,
  listCharacters,
  removeCharacter,
  updateCharacter
} from '../services/character.service'
import { listLines, listProjectLines, saveLines } from '../services/line.service'
import { getOutline, saveOutline } from '../services/outline.service'
import {
  createProject,
  listProjects,
  removeProject,
  updateProject
} from '../services/project.service'
import {
  createSnapshot,
  listSnapshots,
  removeSnapshot,
  restoreSnapshot
} from '../services/snapshot.service'
import { exportProjectToFile, importProjectFromFile } from '../projectFile'
import { getSettings, updateSettings } from '../settings'
import {
  ENDING_TYPES,
  KINDS,
  OUTLINE_MAX_LENGTH,
  id,
  parseCharacter,
  parseDraft,
  parseVariable
} from '../services/parse'
import { arr, obj, oneOf, optNullableStr, optStr, str, title } from '../services/validate'
import {
  createVariable,
  listVariables,
  removeVariable,
  updateVariable
} from '../services/variable.service'

const DIRECTIONS: readonly MoveDirection[] = ['up', 'down']

export function registerIpc(
  onLinesSaved: (chapterId: string) => void,
  onSettingsChanged: () => void
): void {
  ipcMain.handle(IPC.projectList, () => listProjects())
  ipcMain.handle(IPC.projectCreate, (_e, input: unknown) => {
    const o = obj(input, 'input')
    return createProject({
      title: title(o.title, 'title'),
      subtitle: optStr(o.subtitle, 'subtitle', 200),
      description: optStr(o.description, 'description', 5000)
    })
  })
  ipcMain.handle(IPC.projectUpdate, (_e, projectId: unknown, patch: unknown) => {
    const o = obj(patch, 'patch')
    return updateProject(id(projectId), {
      title: o.title === undefined ? undefined : title(o.title, 'title'),
      subtitle: optStr(o.subtitle, 'subtitle', 200),
      description: optStr(o.description, 'description', 5000)
    })
  })
  ipcMain.handle(IPC.projectRemove, (_e, projectId: unknown) => removeProject(id(projectId)))
  ipcMain.handle(IPC.projectExport, (e, projectId: unknown) =>
    exportProjectToFile(BrowserWindow.fromWebContents(e.sender), id(projectId))
  )
  ipcMain.handle(IPC.projectImport, (e) =>
    importProjectFromFile(BrowserWindow.fromWebContents(e.sender))
  )

  ipcMain.handle(IPC.chapterList, (_e, projectId: unknown) => listChapters(id(projectId)))
  ipcMain.handle(IPC.chapterCreate, (_e, input: unknown) => {
    const o = obj(input, 'input')
    return createChapter({
      projectId: id(o.projectId, 'projectId'),
      parentId: o.parentId === null ? null : id(o.parentId, 'parentId'),
      kind: oneOf(o.kind, KINDS, 'kind'),
      title: title(o.title, 'title')
    })
  })
  ipcMain.handle(IPC.chapterUpdate, (_e, chapterId: unknown, patch: unknown) => {
    const o = obj(patch, 'patch')
    return updateChapter(id(chapterId), {
      title: o.title === undefined ? undefined : title(o.title, 'title'),
      summary: optStr(o.summary, 'summary', 5000),
      endingType:
        o.endingType === undefined || o.endingType === null
          ? (o.endingType as null | undefined)
          : oneOf(o.endingType, ENDING_TYPES, 'endingType'),
      endingName: optNullableStr(o.endingName, 'endingName', 100),
      routeName: optNullableStr(o.routeName, 'routeName', 100)
    })
  })
  ipcMain.handle(IPC.chapterMove, (_e, chapterId: unknown, direction: unknown) =>
    moveChapter(id(chapterId), oneOf(direction, DIRECTIONS, 'direction'))
  )
  ipcMain.handle(IPC.chapterRemove, (_e, chapterId: unknown) => removeChapter(id(chapterId)))

  ipcMain.handle(IPC.characterList, (_e, projectId: unknown) => listCharacters(id(projectId)))
  ipcMain.handle(IPC.characterCreate, (_e, projectId: unknown, input: unknown) =>
    createCharacter(id(projectId, 'projectId'), parseCharacter(input))
  )
  ipcMain.handle(IPC.characterUpdate, (_e, characterId: unknown, input: unknown) =>
    updateCharacter(id(characterId), parseCharacter(input))
  )
  ipcMain.handle(IPC.characterRemove, (_e, characterId: unknown) =>
    removeCharacter(id(characterId))
  )

  ipcMain.handle(IPC.variableList, (_e, projectId: unknown) => listVariables(id(projectId)))
  ipcMain.handle(IPC.variableCreate, (_e, projectId: unknown, input: unknown) =>
    createVariable(id(projectId, 'projectId'), parseVariable(input))
  )
  ipcMain.handle(IPC.variableUpdate, (_e, variableId: unknown, input: unknown) =>
    updateVariable(id(variableId), parseVariable(input))
  )
  ipcMain.handle(IPC.variableRemove, (_e, variableId: unknown) => removeVariable(id(variableId)))
  ipcMain.handle(IPC.projectLines, (_e, projectId: unknown) => listProjectLines(id(projectId)))

  ipcMain.handle(IPC.settingsGet, () => getSettings())
  ipcMain.handle(IPC.settingsUpdate, (_e, patch: unknown) => {
    const settings = updateSettings(obj(patch, 'patch'))
    onSettingsChanged()
    return settings
  })

  ipcMain.handle(IPC.outlineGet, (_e, projectId: unknown) => getOutline(id(projectId)))
  ipcMain.handle(IPC.outlineSave, (_e, projectId: unknown, content: unknown) =>
    saveOutline(id(projectId, 'projectId'), str(content, 'content', OUTLINE_MAX_LENGTH))
  )

  ipcMain.handle(IPC.lineList, (_e, chapterId: unknown) => listLines(id(chapterId)))
  ipcMain.handle(IPC.lineSave, (_e, chapterId: unknown, lines: unknown) => {
    const cid = id(chapterId, 'chapterId')
    const chapter = saveLines(cid, arr(lines, 'lines').map(parseDraft))
    onLinesSaved(cid)
    return chapter
  })

  ipcMain.handle(IPC.snapshotList, (_e, chapterId: unknown) => listSnapshots(id(chapterId)))
  ipcMain.handle(IPC.snapshotCreate, (_e, chapterId: unknown) =>
    createSnapshot(id(chapterId), 'manual')
  )
  ipcMain.handle(IPC.snapshotRemove, (_e, snapshotId: unknown) => removeSnapshot(id(snapshotId)))
  ipcMain.handle(IPC.snapshotRestore, (_e, snapshotId: unknown) => restoreSnapshot(id(snapshotId)))
}
