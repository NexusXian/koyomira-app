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
    get: (snapshotId) => ipcRenderer.invoke(IPC.snapshotGet, snapshotId),
    create: (chapterId) => ipcRenderer.invoke(IPC.snapshotCreate, chapterId),
    restore: (snapshotId) => ipcRenderer.invoke(IPC.snapshotRestore, snapshotId),
    remove: (snapshotId) => ipcRenderer.invoke(IPC.snapshotRemove, snapshotId)
  },
  branches: {
    list: (projectId) => ipcRenderer.invoke(IPC.branchList, projectId),
    create: (projectId, input) => ipcRenderer.invoke(IPC.branchCreate, projectId, input),
    update: (id, patch) => ipcRenderer.invoke(IPC.branchUpdate, id, patch),
    remove: (id) => ipcRenderer.invoke(IPC.branchRemove, id),
    getScene: (branchId, chapterId) => ipcRenderer.invoke(IPC.branchSceneGet, branchId, chapterId),
    saveScene: (branchId, chapterId, lines) =>
      ipcRenderer.invoke(IPC.branchSceneSave, branchId, chapterId, lines),
    diff: (branchId) => ipcRenderer.invoke(IPC.branchDiff, branchId),
    diffScene: (branchId, chapterId) =>
      ipcRenderer.invoke(IPC.branchDiffScene, branchId, chapterId),
    diffAgainstMain: (branchId) => ipcRenderer.invoke(IPC.branchDiffMain, branchId),
    diffSceneAgainstMain: (branchId, chapterId) =>
      ipcRenderer.invoke(IPC.branchDiffSceneMain, branchId, chapterId),
    mergePreview: (branchId) => ipcRenderer.invoke(IPC.branchMergePreview, branchId),
    mergeDetail: (branchId, chapterId) =>
      ipcRenderer.invoke(IPC.branchMergeDetail, branchId, chapterId),
    merge: (branchId, chapterIds, resolutions) =>
      ipcRenderer.invoke(IPC.branchMerge, branchId, chapterIds, resolutions)
  },
  search: {
    search: (input) => ipcRenderer.invoke(IPC.searchSearch, input),
    previewReplace: (input) => ipcRenderer.invoke(IPC.searchPreviewReplace, input),
    replace: (input) => ipcRenderer.invoke(IPC.searchReplace, input)
  },
  terms: {
    list: (projectId) => ipcRenderer.invoke(IPC.termList, projectId),
    create: (projectId, input) => ipcRenderer.invoke(IPC.termCreate, projectId, input),
    update: (id, input) => ipcRenderer.invoke(IPC.termUpdate, id, input),
    remove: (id) => ipcRenderer.invoke(IPC.termRemove, id)
  },
  threads: {
    list: (projectId) => ipcRenderer.invoke(IPC.threadList, projectId),
    create: (projectId, input) => ipcRenderer.invoke(IPC.threadCreate, projectId, input),
    update: (id, input) => ipcRenderer.invoke(IPC.threadUpdate, id, input),
    remove: (id) => ipcRenderer.invoke(IPC.threadRemove, id),
    linkScene: (threadId, chapterId) => ipcRenderer.invoke(IPC.threadLink, threadId, chapterId),
    unlinkScene: (linkId) => ipcRenderer.invoke(IPC.threadUnlink, linkId)
  },
  annotations: {
    list: (projectId) => ipcRenderer.invoke(IPC.annotationList, projectId),
    create: (projectId, chapterId, input) =>
      ipcRenderer.invoke(IPC.annotationCreate, projectId, chapterId, input),
    update: (id, input) => ipcRenderer.invoke(IPC.annotationUpdate, id, input),
    remove: (id) => ipcRenderer.invoke(IPC.annotationRemove, id)
  },
  snippets: {
    list: (projectId) => ipcRenderer.invoke(IPC.snippetList, projectId),
    create: (projectId, input) => ipcRenderer.invoke(IPC.snippetCreate, projectId, input),
    update: (id, input) => ipcRenderer.invoke(IPC.snippetUpdate, id, input),
    remove: (id) => ipcRenderer.invoke(IPC.snippetRemove, id),
    importFromFile: (projectId) => ipcRenderer.invoke(IPC.snippetImport, projectId),
    exportToFile: (projectId) => ipcRenderer.invoke(IPC.snippetExport, projectId)
  },
  stats: {
    overview: (projectId) => ipcRenderer.invoke(IPC.statsOverview, projectId),
    daily: (projectId, days) => ipcRenderer.invoke(IPC.statsDaily, projectId, days),
    setGoals: (projectId, goals) => ipcRenderer.invoke(IPC.statsGoals, projectId, goals)
  },
  exports: {
    script: (projectId, options) => ipcRenderer.invoke(IPC.scriptExport, projectId, options)
  },
  settings: {
    get: () => ipcRenderer.invoke(IPC.settingsGet),
    update: (patch) => ipcRenderer.invoke(IPC.settingsUpdate, patch)
  },
  backups: {
    list: () => ipcRenderer.invoke(IPC.backupList),
    status: () => ipcRenderer.invoke(IPC.backupStatus),
    create: () => ipcRenderer.invoke(IPC.backupCreate),
    remove: (name) => ipcRenderer.invoke(IPC.backupRemove, name),
    restore: (name) => ipcRenderer.invoke(IPC.backupRestore, name),
    openFolder: () => ipcRenderer.invoke(IPC.backupOpenFolder)
  },
  fonts: {
    list: (refresh) => ipcRenderer.invoke(IPC.fontsList, refresh === true)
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
    },
    toggleFullScreen: () => ipcRenderer.invoke(IPC.toggleFullScreen)
  }
}

contextBridge.exposeInMainWorld('api', api)
