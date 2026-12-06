import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type KoyomiraApi, type MenuCommand } from '../shared/api'
import type { AIStreamEnvelope } from '../shared/ai'
import type { CloudStatus } from '../shared/cloud'
import type { TeamLocalState } from '../shared/team'
import type { UpdateState } from '../shared/updater'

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
    remove: (id) => ipcRenderer.invoke(IPC.termRemove, id),
    references: (id) => ipcRenderer.invoke(IPC.termReferences, id)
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
  ai: {
    providers: {
      list: () => ipcRenderer.invoke(IPC.aiProviderList),
      create: (input) => ipcRenderer.invoke(IPC.aiProviderCreate, input),
      update: (id, patch) => ipcRenderer.invoke(IPC.aiProviderUpdate, id, patch),
      remove: (id) => ipcRenderer.invoke(IPC.aiProviderRemove, id),
      test: (id) => ipcRenderer.invoke(IPC.aiProviderTest, id),
      discoverModels: (id) => ipcRenderer.invoke(IPC.aiProviderDiscover, id)
    },
    credentials: {
      set: (id, apiKey) => ipcRenderer.invoke(IPC.aiCredentialSet, id, apiKey),
      has: (id) => ipcRenderer.invoke(IPC.aiCredentialHas, id),
      clear: (id) => ipcRenderer.invoke(IPC.aiCredentialClear, id)
    },
    models: {
      list: (providerId) => ipcRenderer.invoke(IPC.aiModelList, providerId),
      add: (providerId, input) => ipcRenderer.invoke(IPC.aiModelAdd, providerId, input),
      update: (id, patch) => ipcRenderer.invoke(IPC.aiModelUpdate, id, patch),
      remove: (id) => ipcRenderer.invoke(IPC.aiModelRemove, id)
    },
    features: {
      list: () => ipcRenderer.invoke(IPC.aiFeatureList),
      set: (feature, input) => ipcRenderer.invoke(IPC.aiFeatureSet, feature, input),
      clear: (feature) => ipcRenderer.invoke(IPC.aiFeatureClear, feature)
    },
    chat: {
      start: (request) => ipcRenderer.invoke(IPC.aiChatStart, request),
      cancel: (requestId) => ipcRenderer.invoke(IPC.aiChatCancel, requestId),
      onEvent: (callback) => {
        const listener = (_e: Electron.IpcRendererEvent, envelope: AIStreamEnvelope): void =>
          callback(envelope)
        ipcRenderer.on(IPC.aiStreamEvent, listener)
        return () => ipcRenderer.removeListener(IPC.aiStreamEvent, listener)
      }
    },
    generate: (request) => ipcRenderer.invoke(IPC.aiGenerate, request),
    analyze: (request) => ipcRenderer.invoke(IPC.aiAnalyze, request),
    roleReport: (request) => ipcRenderer.invoke(IPC.aiRoleReport, request)
  },
  cloud: {
    status: () => ipcRenderer.invoke(IPC.cloudStatus),
    login: (input) => ipcRenderer.invoke(IPC.cloudLogin, input),
    register: (input) => ipcRenderer.invoke(IPC.cloudRegister, input),
    registerCode: (email) => ipcRenderer.invoke(IPC.cloudRegisterCode, email),
    logout: () => ipcRenderer.invoke(IPC.cloudLogout),
    sync: () => ipcRenderer.invoke(IPC.cloudSync),
    resolveConflict: (cloudId, resolution) =>
      ipcRenderer.invoke(IPC.cloudResolveConflict, cloudId, resolution),
    uploadSettings: () => ipcRenderer.invoke(IPC.cloudUploadSettings),
    downloadSettings: () => ipcRenderer.invoke(IPC.cloudDownloadSettings),
    updateProfile: (input) => ipcRenderer.invoke(IPC.cloudUpdateProfile, input),
    onEvent: (callback) => {
      const listener = (_e: Electron.IpcRendererEvent, status: CloudStatus): void =>
        callback(status)
      ipcRenderer.on(IPC.cloudEvent, listener)
      return () => ipcRenderer.removeListener(IPC.cloudEvent, listener)
    }
  },
  team: {
    list: () => ipcRenderer.invoke(IPC.teamList),
    create: (input) => ipcRenderer.invoke(IPC.teamCreate, input),
    update: (id, patch) => ipcRenderer.invoke(IPC.teamUpdate, id, patch),
    remove: (id) => ipcRenderer.invoke(IPC.teamRemove, id),
    transfer: (id, userId) => ipcRenderer.invoke(IPC.teamTransfer, id, userId),
    leave: (id) => ipcRenderer.invoke(IPC.teamLeave, id),
    members: (id) => ipcRenderer.invoke(IPC.teamMembers, id),
    updateMember: (id, userId, role) => ipcRenderer.invoke(IPC.teamMemberUpdate, id, userId, role),
    removeMember: (id, userId) => ipcRenderer.invoke(IPC.teamMemberRemove, id, userId),
    invite: (id, input) => ipcRenderer.invoke(IPC.teamInvite, id, input),
    invitations: (id) => ipcRenderer.invoke(IPC.teamInvitations, id),
    revokeInvitation: (id, invitationId) =>
      ipcRenderer.invoke(IPC.teamInviteRevoke, id, invitationId),
    previewInvitation: (token) => ipcRenderer.invoke(IPC.teamInvitePreview, token),
    acceptInvitation: (token) => ipcRenderer.invoke(IPC.teamInviteAccept, token),
    projects: (id) => ipcRenderer.invoke(IPC.teamProjects, id),
    shareProject: (id, input) => ipcRenderer.invoke(IPC.teamProjectShare, id, input),
    updateProject: (projectId, patch) =>
      ipcRenderer.invoke(IPC.teamProjectUpdate, projectId, patch),
    removeProject: (projectId) => ipcRenderer.invoke(IPC.teamProjectRemove, projectId),
    projectMembers: (projectId) => ipcRenderer.invoke(IPC.teamProjectMembers, projectId),
    setProjectMember: (projectId, userId, input) =>
      ipcRenderer.invoke(IPC.teamProjectMemberSet, projectId, userId, input),
    resetProjectMember: (projectId, userId) =>
      ipcRenderer.invoke(IPC.teamProjectMemberReset, projectId, userId),
    presence: (projectId, input) => ipcRenderer.invoke(IPC.teamPresence, projectId, input),
    leavePresence: (projectId) => ipcRenderer.invoke(IPC.teamPresenceLeave, projectId),
    sync: () => ipcRenderer.invoke(IPC.teamSync),
    resolve: (projectId, resolution) => ipcRenderer.invoke(IPC.teamResolve, projectId, resolution),
    localProjects: () => ipcRenderer.invoke(IPC.teamLocalProjects),
    localState: () => ipcRenderer.invoke(IPC.teamLocalState),
    download: (projectId) => ipcRenderer.invoke(IPC.teamDownload, projectId),
    forget: (projectId) => ipcRenderer.invoke(IPC.teamForget, projectId),
    onEvent: (callback) => {
      const listener = (_e: Electron.IpcRendererEvent, state: TeamLocalState): void =>
        callback(state)
      ipcRenderer.on(IPC.teamEvent, listener)
      return () => ipcRenderer.removeListener(IPC.teamEvent, listener)
    }
  },
  backups: {
    list: () => ipcRenderer.invoke(IPC.backupList),
    status: () => ipcRenderer.invoke(IPC.backupStatus),
    create: () => ipcRenderer.invoke(IPC.backupCreate),
    remove: (name) => ipcRenderer.invoke(IPC.backupRemove, name),
    removeMany: (names) => ipcRenderer.invoke(IPC.backupRemoveMany, names),
    restore: (name) => ipcRenderer.invoke(IPC.backupRestore, name),
    openFolder: () => ipcRenderer.invoke(IPC.backupOpenFolder)
  },
  fonts: {
    list: (refresh) => ipcRenderer.invoke(IPC.fontsList, refresh === true)
  },
  updater: {
    state: () => ipcRenderer.invoke(IPC.updaterState),
    check: () => ipcRenderer.invoke(IPC.updaterCheck),
    download: () => ipcRenderer.invoke(IPC.updaterDownload),
    install: () => ipcRenderer.invoke(IPC.updaterInstall),
    onState: (callback) => {
      const listener = (_e: Electron.IpcRendererEvent, state: UpdateState): void => callback(state)
      ipcRenderer.on(IPC.updaterEvent, listener)
      return () => ipcRenderer.removeListener(IPC.updaterEvent, listener)
    }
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
