import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type KoyomiraApi, type MenuCommand } from '../shared/api'

const api: KoyomiraApi = {
  platform: process.platform,
  projects: {
    list: () => ipcRenderer.invoke(IPC.projectList),
    create: (input) => ipcRenderer.invoke(IPC.projectCreate, input),
    update: (id, patch) => ipcRenderer.invoke(IPC.projectUpdate, id, patch),
    remove: (id) => ipcRenderer.invoke(IPC.projectRemove, id),
    exportToFile: (id) => ipcRenderer.invoke(IPC.projectExport, id),
    importFromFile: () => ipcRenderer.invoke(IPC.projectImport)
  },
  chapters: {
    list: (projectId) => ipcRenderer.invoke(IPC.chapterList, projectId),
    create: (input) => ipcRenderer.invoke(IPC.chapterCreate, input),
    update: (id, patch) => ipcRenderer.invoke(IPC.chapterUpdate, id, patch),
    move: (id, direction) => ipcRenderer.invoke(IPC.chapterMove, id, direction),
    remove: (id) => ipcRenderer.invoke(IPC.chapterRemove, id)
  },
  characters: {
    list: (projectId) => ipcRenderer.invoke(IPC.characterList, projectId),
    create: (projectId, input) => ipcRenderer.invoke(IPC.characterCreate, projectId, input),
    update: (id, input) => ipcRenderer.invoke(IPC.characterUpdate, id, input),
    remove: (id) => ipcRenderer.invoke(IPC.characterRemove, id)
  },
  variables: {
    list: (projectId) => ipcRenderer.invoke(IPC.variableList, projectId),
    create: (projectId, input) => ipcRenderer.invoke(IPC.variableCreate, projectId, input),
    update: (id, input) => ipcRenderer.invoke(IPC.variableUpdate, id, input),
    remove: (id) => ipcRenderer.invoke(IPC.variableRemove, id)
  },
  outlines: {
    get: (projectId) => ipcRenderer.invoke(IPC.outlineGet, projectId),
    save: (projectId, content) => ipcRenderer.invoke(IPC.outlineSave, projectId, content)
  },
  lines: {
    list: (chapterId) => ipcRenderer.invoke(IPC.lineList, chapterId),
    save: (chapterId, lines) => ipcRenderer.invoke(IPC.lineSave, chapterId, lines),
    listProject: (projectId) => ipcRenderer.invoke(IPC.projectLines, projectId)
  },
  snapshots: {
    list: (chapterId) => ipcRenderer.invoke(IPC.snapshotList, chapterId),
    create: (chapterId) => ipcRenderer.invoke(IPC.snapshotCreate, chapterId),
    restore: (snapshotId) => ipcRenderer.invoke(IPC.snapshotRestore, snapshotId),
    remove: (snapshotId) => ipcRenderer.invoke(IPC.snapshotRemove, snapshotId)
  },
  settings: {
    get: () => ipcRenderer.invoke(IPC.settingsGet),
    update: (patch) => ipcRenderer.invoke(IPC.settingsUpdate, patch)
  },
  app: {
    onFlushRequest: (handler) => {
      const listener = async (): Promise<void> => {
        let ok = false
        try {
          ok = await handler()
        } finally {
          ipcRenderer.send(IPC.flushResult, ok)
        }
      }
      ipcRenderer.on(IPC.flushRequest, listener)
      return () => ipcRenderer.removeListener(IPC.flushRequest, listener)
    },
    onMenuCommand: (handler) => {
      const listener = (_e: Electron.IpcRendererEvent, command: MenuCommand): void =>
        handler(command)
      ipcRenderer.on(IPC.menuCommand, listener)
      return () => ipcRenderer.removeListener(IPC.menuCommand, listener)
    }
  }
}

contextBridge.exposeInMainWorld('api', api)
