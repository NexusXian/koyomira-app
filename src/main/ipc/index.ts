import { BrowserWindow, ipcMain } from 'electron'
import { IPC } from '../../shared/api'
import { ASSIGNABLE_ROLES, type TeamPermission, type TeamProjectRole } from '../../shared/team'
import type { MoveDirection } from '../../shared/types'
import {
  createAnnotation,
  listAnnotations,
  removeAnnotation,
  updateAnnotation
} from '../services/annotation.service'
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
  applyReplace,
  previewReplace,
  searchProject,
  termReferences
} from '../services/search.service'
import {
  createSnapshot,
  getSnapshot,
  listSnapshots,
  removeSnapshot,
  restoreSnapshot
} from '../services/snapshot.service'
import {
  createBranch,
  getBranchScene,
  listBranches,
  removeBranch,
  saveBranchScene,
  updateBranch
} from '../services/branch.service'
import {
  getBranchDiffAgainstMain,
  getBranchDiffSummary,
  getBranchSceneDiff,
  getBranchSceneDiffAgainstMain
} from '../services/branchDiff.service'
import { getMergeDetail, mergeScenes, previewMerge } from '../services/branchMerge.service'
import { getStatsOverview, getDailyStats, setGoals } from '../services/stats.service'
import { createTerm, listTerms, removeTerm, updateTerm } from '../services/term.service'
import {
  createThread,
  linkScene,
  listThreads,
  removeThread,
  unlinkScene,
  updateThread
} from '../services/thread.service'
import { exportProjectToFile, importProjectFromFile } from '../projectFile'
import { exportSnippetsToFile, importSnippetsFromFile } from '../snippetFile'
import { exportScriptToFile } from '../scriptExport'
import { getSettings, updateSettings } from '../settings'
import { listSystemFonts } from '../fonts'
import { cancelChat, startChat } from '../ai/chat'
import { toAIError } from '../ai/errors'
import { analyzeProject } from '../ai/analysis'
import { roleReport } from '../ai/role'
import { generate as generateAI } from '../ai/service'
import {
  addModel,
  createProvider,
  discoverProviderModels,
  findModel,
  getProvider,
  listFeatureConfigs,
  listModels,
  listProviders,
  removeFeatureConfig,
  removeModel,
  removeProvider,
  setFeatureConfig,
  setProviderCredential,
  testProvider,
  updateModel,
  updateProvider
} from '../ai/providers'
import {
  parseAnalyzeRequest,
  parseChatRequest,
  parseFeatureInput,
  parseFeatureKey,
  parseId,
  parseModelInput,
  parseModelPatch,
  parseProviderInput,
  parseProviderPatch,
  parseRoleReportRequest
} from '../ai/schemas'
import {
  createManualBackup,
  getBackupStatus,
  listBackups,
  openBackupsFolder,
  removeBackup,
  removeBackups,
  restoreBackup
} from '../backup'
import {
  cloudLogin,
  cloudLogout,
  cloudRegister,
  cloudRegisterCode,
  cloudSync,
  cloudUpdateProfile,
  downloadCloudSettings,
  getCloudStatus,
  noteLocalProjectDeleted,
  resolveCloudConflict,
  uploadCloudSettings
} from '../cloud/sync'
import { getUser } from '../cloud/store'
import {
  KINDS,
  OUTLINE_MAX_LENGTH,
  id,
  parseAnnotation,
  parseAvatar,
  parseBranchInput,
  parseBranchPatch,
  parseChapterPatch,
  parseCharacter,
  parseDraft,
  parseExportOptions,
  parseGoals,
  parseIds,
  parseLines,
  parseMergeResolutions,
  parseReplaceInput,
  parseSearchInput,
  parseSnippet,
  parseTerm,
  parseThread,
  parseVariable
} from '../services/parse'
import {
  arr,
  backupName,
  obj,
  oneOf,
  optNatural,
  optStr,
  positiveInt,
  str,
  title
} from '../services/validate'
import {
  createVariable,
  listVariables,
  removeVariable,
  updateVariable
} from '../services/variable.service'
import {
  createSnippet,
  listSnippets,
  removeSnippet,
  updateSnippet
} from '../services/snippet.service'
import * as teamClient from '../team/client'
import { teamPresenceHeartbeat, teamPresenceLeave } from '../team/presence'
import {
  getTeamLocalState,
  teamDownloadProject,
  teamListWorkspaces,
  teamForgetProject,
  teamLocalProjects,
  teamRemoveProject,
  teamResolveConflict,
  teamShareProject,
  teamSync
} from '../team/sync'
import { checkForUpdates, downloadUpdate, getUpdateState, installUpdate } from '../updater'

const DIRECTIONS: readonly MoveDirection[] = ['up', 'down']
const PROJECT_ROLES: readonly TeamProjectRole[] = ['writer', 'reviewer']
const TEAM_PERMISSIONS: readonly TeamPermission[] = [
  'project.read',
  'project.update',
  'chapter.read',
  'chapter.create',
  'chapter.update',
  'chapter.delete',
  'character.read',
  'character.update',
  'term.read',
  'term.update',
  'branch.create',
  'branch.merge',
  'annotation.create',
  'annotation.update',
  'annotation.resolve',
  'suggestion.create',
  'suggestion.accept',
  'suggestion.reject'
]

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
  ipcMain.handle(IPC.projectRemove, (_e, projectId: unknown) => {
    const project = id(projectId)
    noteLocalProjectDeleted(project)
    return removeProject(project)
  })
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
  ipcMain.handle(IPC.chapterUpdate, (_e, chapterId: unknown, patch: unknown) =>
    updateChapter(id(chapterId), parseChapterPatch(patch))
  )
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
  ipcMain.handle(IPC.fontsList, (_e, refresh: unknown) => listSystemFonts(refresh === true))

  ipcMain.handle(IPC.aiProviderList, () => listProviders())
  ipcMain.handle(IPC.aiProviderCreate, (_e, input: unknown) =>
    createProvider(parseProviderInput(input))
  )
  ipcMain.handle(IPC.aiProviderUpdate, (_e, id: unknown, patch: unknown) =>
    updateProvider(parseId(id, 'providerId'), parseProviderPatch(patch))
  )
  ipcMain.handle(IPC.aiProviderRemove, (_e, id: unknown) =>
    removeProvider(parseId(id, 'providerId'))
  )
  ipcMain.handle(IPC.aiProviderTest, (_e, id: unknown) => testProvider(parseId(id, 'providerId')))
  ipcMain.handle(IPC.aiProviderDiscover, (_e, id: unknown) =>
    discoverProviderModels(parseId(id, 'providerId'))
  )

  ipcMain.handle(IPC.aiCredentialSet, (_e, id: unknown, apiKey: unknown) => {
    setProviderCredential(parseId(id, 'providerId'), str(apiKey, 'apiKey', 8192))
  })
  ipcMain.handle(
    IPC.aiCredentialHas,
    (_e, id: unknown) => getProvider(parseId(id, 'providerId')).hasCredential
  )
  ipcMain.handle(IPC.aiCredentialClear, (_e, id: unknown) => {
    setProviderCredential(parseId(id, 'providerId'), null)
  })

  ipcMain.handle(IPC.aiModelList, (_e, providerId: unknown) =>
    listModels(providerId === undefined ? undefined : parseId(providerId, 'providerId'))
  )
  ipcMain.handle(IPC.aiModelAdd, (_e, providerId: unknown, input: unknown) =>
    addModel(parseId(providerId, 'providerId'), parseModelInput(input))
  )
  ipcMain.handle(IPC.aiModelUpdate, (_e, id: unknown, patch: unknown) =>
    updateModel(parseId(id, 'modelId'), parseModelPatch(patch))
  )
  ipcMain.handle(IPC.aiModelRemove, (_e, id: unknown) => removeModel(parseId(id, 'modelId')))

  ipcMain.handle(IPC.aiFeatureList, () => listFeatureConfigs())
  ipcMain.handle(IPC.aiFeatureSet, (_e, feature: unknown, input: unknown) => {
    const key = parseFeatureKey(feature)
    const value = parseFeatureInput(input)
    if (value.providerId) getProvider(value.providerId)
    if (value.providerId && value.modelId && !findModel(value.providerId, value.modelId)) {
      throw new Error('The selected AI model is not available.')
    }
    return setFeatureConfig(key, value.providerId, value.modelId, value.parameters)
  })
  ipcMain.handle(IPC.aiFeatureClear, (_e, feature: unknown) =>
    removeFeatureConfig(parseFeatureKey(feature))
  )

  ipcMain.handle(IPC.aiChatStart, (e, request: unknown) => {
    try {
      return startChat(e.sender, parseChatRequest(request))
    } catch (error) {
      return { ok: false, error: toAIError(error, 'INVALID_RESPONSE') }
    }
  })
  ipcMain.handle(IPC.aiChatCancel, (e, requestId: unknown) =>
    cancelChat(e.sender.id, str(requestId, 'requestId', 200))
  )
  ipcMain.handle(IPC.aiGenerate, async (_e, request: unknown) => {
    try {
      const response = await generateAI(parseChatRequest(request))
      return { ok: true, ...response }
    } catch (error) {
      return { ok: false, error: toAIError(error) }
    }
  })
  ipcMain.handle(IPC.aiAnalyze, async (_e, request: unknown) => {
    try {
      return { ok: true, findings: await analyzeProject(parseAnalyzeRequest(request)) }
    } catch (error) {
      return { ok: false, error: toAIError(error) }
    }
  })
  ipcMain.handle(IPC.aiRoleReport, async (_e, request: unknown) => {
    try {
      return { ok: true, report: await roleReport(parseRoleReportRequest(request)) }
    } catch (error) {
      return { ok: false, error: toAIError(error) }
    }
  })

  ipcMain.handle(IPC.backupList, () => listBackups())
  ipcMain.handle(IPC.backupStatus, () => getBackupStatus())
  ipcMain.handle(IPC.backupCreate, () => createManualBackup())
  ipcMain.handle(IPC.backupRemove, (_e, name: unknown) => removeBackup(backupName(name, 'name')))
  ipcMain.handle(IPC.backupRemoveMany, (_e, names: unknown) =>
    removeBackups(arr(names, 'names').map((name) => backupName(name, 'name')))
  )
  ipcMain.handle(IPC.backupRestore, (e, name: unknown) =>
    restoreBackup(e.sender, backupName(name, 'name'))
  )
  ipcMain.handle(IPC.backupOpenFolder, () => openBackupsFolder())

  ipcMain.handle(IPC.updaterState, () => getUpdateState())
  ipcMain.handle(IPC.updaterCheck, () => checkForUpdates(false))
  ipcMain.handle(IPC.updaterDownload, () => downloadUpdate())
  ipcMain.handle(IPC.updaterInstall, (e) => installUpdate(e.sender))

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
  ipcMain.handle(IPC.snapshotGet, (_e, snapshotId: unknown) => getSnapshot(id(snapshotId)))
  ipcMain.handle(IPC.snapshotCreate, (_e, chapterId: unknown) =>
    createSnapshot(id(chapterId), 'manual')
  )
  ipcMain.handle(IPC.snapshotRemove, (_e, snapshotId: unknown) => removeSnapshot(id(snapshotId)))
  ipcMain.handle(IPC.snapshotRestore, (_e, snapshotId: unknown) => restoreSnapshot(id(snapshotId)))

  ipcMain.handle(IPC.branchList, (_e, projectId: unknown) => listBranches(id(projectId)))
  ipcMain.handle(IPC.branchCreate, (_e, projectId: unknown, input: unknown) =>
    createBranch(id(projectId, 'projectId'), parseBranchInput(input))
  )
  ipcMain.handle(IPC.branchUpdate, (_e, branchId: unknown, patch: unknown) =>
    updateBranch(id(branchId, 'branchId'), parseBranchPatch(patch))
  )
  ipcMain.handle(IPC.branchRemove, (_e, branchId: unknown) => removeBranch(id(branchId)))
  ipcMain.handle(IPC.branchSceneGet, (_e, branchId: unknown, chapterId: unknown) =>
    getBranchScene(id(branchId, 'branchId'), id(chapterId, 'chapterId'))
  )
  ipcMain.handle(
    IPC.branchSceneSave,
    (_e, branchId: unknown, chapterId: unknown, lines: unknown) => {
      saveBranchScene(id(branchId, 'branchId'), id(chapterId, 'chapterId'), parseLines(lines))
    }
  )
  ipcMain.handle(IPC.branchDiff, (_e, branchId: unknown) =>
    getBranchDiffSummary(id(branchId, 'branchId'))
  )
  ipcMain.handle(IPC.branchDiffScene, (_e, branchId: unknown, chapterId: unknown) =>
    getBranchSceneDiff(id(branchId, 'branchId'), id(chapterId, 'chapterId'))
  )
  ipcMain.handle(IPC.branchDiffMain, (_e, branchId: unknown) =>
    getBranchDiffAgainstMain(id(branchId, 'branchId'))
  )
  ipcMain.handle(IPC.branchDiffSceneMain, (_e, branchId: unknown, chapterId: unknown) =>
    getBranchSceneDiffAgainstMain(id(branchId, 'branchId'), id(chapterId, 'chapterId'))
  )
  ipcMain.handle(IPC.branchMergePreview, (_e, branchId: unknown) =>
    previewMerge(id(branchId, 'branchId'))
  )
  ipcMain.handle(IPC.branchMergeDetail, (_e, branchId: unknown, chapterId: unknown) =>
    getMergeDetail(id(branchId, 'branchId'), id(chapterId, 'chapterId'))
  )
  ipcMain.handle(
    IPC.branchMerge,
    (_e, branchId: unknown, chapterIds: unknown, resolutions: unknown) =>
      mergeScenes(
        id(branchId, 'branchId'),
        parseIds(chapterIds, 'chapterIds'),
        parseMergeResolutions(resolutions)
      )
  )

  ipcMain.handle(IPC.searchSearch, (_e, input: unknown) => searchProject(parseSearchInput(input)))
  ipcMain.handle(IPC.searchPreviewReplace, (_e, input: unknown) =>
    previewReplace(parseReplaceInput(input))
  )
  ipcMain.handle(IPC.searchReplace, (_e, input: unknown) => applyReplace(parseReplaceInput(input)))

  ipcMain.handle(IPC.termList, (_e, projectId: unknown) => listTerms(id(projectId)))
  ipcMain.handle(IPC.termCreate, (_e, projectId: unknown, input: unknown) =>
    createTerm(id(projectId, 'projectId'), parseTerm(input))
  )
  ipcMain.handle(IPC.termUpdate, (_e, termId: unknown, input: unknown) =>
    updateTerm(id(termId), parseTerm(input))
  )
  ipcMain.handle(IPC.termRemove, (_e, termId: unknown) => removeTerm(id(termId)))
  ipcMain.handle(IPC.termReferences, (_e, termId: unknown) => termReferences(id(termId)))

  ipcMain.handle(IPC.threadList, (_e, projectId: unknown) => listThreads(id(projectId)))
  ipcMain.handle(IPC.threadCreate, (_e, projectId: unknown, input: unknown) =>
    createThread(id(projectId, 'projectId'), parseThread(input))
  )
  ipcMain.handle(IPC.threadUpdate, (_e, threadId: unknown, input: unknown) =>
    updateThread(id(threadId), parseThread(input))
  )
  ipcMain.handle(IPC.threadRemove, (_e, threadId: unknown) => removeThread(id(threadId)))
  ipcMain.handle(IPC.threadLink, (_e, threadId: unknown, chapterId: unknown) =>
    linkScene(id(threadId), id(chapterId, 'chapterId'))
  )
  ipcMain.handle(IPC.threadUnlink, (_e, linkId: unknown) => unlinkScene(id(linkId)))

  ipcMain.handle(IPC.annotationList, (_e, projectId: unknown) =>
    listAnnotations(id(projectId, 'projectId'))
  )
  ipcMain.handle(
    IPC.annotationCreate,
    (_e, projectId: unknown, chapterId: unknown, input: unknown) => {
      const user = getUser()
      return createAnnotation(
        id(projectId, 'projectId'),
        id(chapterId, 'chapterId'),
        parseAnnotation(input),
        user ? { id: user.id, name: user.nickname || user.username } : null
      )
    }
  )
  ipcMain.handle(IPC.annotationUpdate, (_e, annotationId: unknown, input: unknown) =>
    updateAnnotation(id(annotationId), parseAnnotation(input))
  )
  ipcMain.handle(IPC.annotationRemove, (_e, annotationId: unknown) =>
    removeAnnotation(id(annotationId))
  )

  ipcMain.handle(IPC.snippetList, (_e, projectId: unknown) =>
    listSnippets(id(projectId, 'projectId'))
  )
  ipcMain.handle(IPC.snippetCreate, (_e, projectId: unknown, input: unknown) =>
    createSnippet(id(projectId, 'projectId'), parseSnippet(input))
  )
  ipcMain.handle(IPC.snippetUpdate, (_e, snippetId: unknown, input: unknown) =>
    updateSnippet(id(snippetId), parseSnippet(input))
  )
  ipcMain.handle(IPC.snippetRemove, (_e, snippetId: unknown) => removeSnippet(id(snippetId)))
  ipcMain.handle(IPC.snippetImport, (e, projectId: unknown) =>
    importSnippetsFromFile(BrowserWindow.fromWebContents(e.sender), id(projectId, 'projectId'))
  )
  ipcMain.handle(IPC.snippetExport, (e, projectId: unknown) =>
    exportSnippetsToFile(BrowserWindow.fromWebContents(e.sender), id(projectId, 'projectId'))
  )

  ipcMain.handle(IPC.toggleFullScreen, (e) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    if (!win) return false
    const next = !win.isFullScreen()
    win.setFullScreen(next)
    return next
  })

  ipcMain.handle(IPC.statsOverview, (_e, projectId: unknown) => getStatsOverview(id(projectId)))
  ipcMain.handle(IPC.statsDaily, (_e, projectId: unknown, days: unknown) =>
    getDailyStats(id(projectId), optNatural(days, 'days') ?? 30)
  )
  ipcMain.handle(IPC.statsGoals, (_e, projectId: unknown, goals: unknown) =>
    setGoals(id(projectId), parseGoals(goals))
  )

  ipcMain.handle(IPC.scriptExport, (e, projectId: unknown, options: unknown) =>
    exportScriptToFile(
      BrowserWindow.fromWebContents(e.sender),
      id(projectId),
      parseExportOptions(options)
    )
  )

  ipcMain.handle(IPC.cloudStatus, () => getCloudStatus())
  ipcMain.handle(IPC.cloudLogin, (_e, input: unknown) => {
    const o = obj(input, 'input')
    return cloudLogin({
      account: str(o.account, 'account', 254),
      password: str(o.password, 'password', 255)
    })
  })
  ipcMain.handle(IPC.cloudRegister, (_e, input: unknown) => {
    const o = obj(input, 'input')
    return cloudRegister({
      username: str(o.username, 'username', 50),
      email: str(o.email, 'email', 254),
      password: str(o.password, 'password', 72),
      confirmPassword: str(o.confirmPassword, 'confirmPassword', 72),
      code: str(o.code, 'code', 6)
    })
  })
  ipcMain.handle(IPC.cloudRegisterCode, (_e, email: unknown) =>
    cloudRegisterCode(str(email, 'email', 254))
  )
  ipcMain.handle(IPC.cloudLogout, () => cloudLogout())
  ipcMain.handle(IPC.cloudSync, () => cloudSync())
  ipcMain.handle(IPC.cloudResolveConflict, (_e, cloudId: unknown, resolution: unknown) =>
    resolveCloudConflict(id(cloudId), oneOf(resolution, ['cloud', 'local'] as const, 'resolution'))
  )
  ipcMain.handle(IPC.cloudUploadSettings, () => uploadCloudSettings())
  ipcMain.handle(IPC.cloudDownloadSettings, () => downloadCloudSettings())
  ipcMain.handle(IPC.cloudUpdateProfile, (_e, input: unknown) => {
    const o = obj(input, 'input')
    return cloudUpdateProfile({
      nickname: str(o.nickname, 'nickname', 50),
      avatar: parseAvatar(o.avatar) ?? null
    })
  })

  ipcMain.handle(IPC.teamList, () => teamListWorkspaces())
  ipcMain.handle(IPC.teamCreate, (_e, input: unknown) => {
    const o = obj(input, 'input')
    return teamClient.createWorkspace({
      name: title(o.name, 'name'),
      description: optStr(o.description, 'description', 2000)
    })
  })
  ipcMain.handle(IPC.teamUpdate, (_e, workspaceId: unknown, patch: unknown) => {
    const o = obj(patch, 'patch')
    return teamClient.updateWorkspace(id(workspaceId, 'workspaceId'), {
      name: o.name === undefined ? undefined : title(o.name, 'name'),
      description:
        o.description === undefined ? undefined : str(o.description, 'description', 2000),
      avatar: o.avatar === undefined ? undefined : (parseAvatar(o.avatar) ?? null)
    })
  })
  ipcMain.handle(IPC.teamRemove, (_e, workspaceId: unknown) =>
    teamClient.deleteWorkspace(id(workspaceId, 'workspaceId'))
  )
  ipcMain.handle(IPC.teamTransfer, (_e, workspaceId: unknown, userId: unknown) =>
    teamClient.transferWorkspace(id(workspaceId, 'workspaceId'), positiveInt(userId, 'userId'))
  )
  ipcMain.handle(IPC.teamLeave, (_e, workspaceId: unknown) =>
    teamClient.leaveWorkspace(id(workspaceId, 'workspaceId'))
  )
  ipcMain.handle(IPC.teamMembers, (_e, workspaceId: unknown) =>
    teamClient.listMembers(id(workspaceId, 'workspaceId'))
  )
  ipcMain.handle(IPC.teamMemberUpdate, (_e, workspaceId: unknown, userId: unknown, role: unknown) =>
    teamClient.updateMember(
      id(workspaceId, 'workspaceId'),
      positiveInt(userId, 'userId'),
      oneOf(role, ASSIGNABLE_ROLES, 'role')
    )
  )
  ipcMain.handle(IPC.teamMemberRemove, (_e, workspaceId: unknown, userId: unknown) =>
    teamClient.removeMember(id(workspaceId, 'workspaceId'), positiveInt(userId, 'userId'))
  )
  ipcMain.handle(IPC.teamInvite, (_e, workspaceId: unknown, input: unknown) => {
    const o = obj(input, 'input')
    return teamClient.createInvitation(id(workspaceId, 'workspaceId'), {
      email: optStr(o.email, 'email', 254),
      role: oneOf(o.role, ASSIGNABLE_ROLES, 'role')
    })
  })
  ipcMain.handle(IPC.teamInvitations, (_e, workspaceId: unknown) =>
    teamClient.listInvitations(id(workspaceId, 'workspaceId'))
  )
  ipcMain.handle(IPC.teamInviteRevoke, (_e, workspaceId: unknown, invitationId: unknown) =>
    teamClient.revokeInvitation(id(workspaceId, 'workspaceId'), id(invitationId, 'invitationId'))
  )
  ipcMain.handle(IPC.teamInvitePreview, (_e, token: unknown) =>
    teamClient.previewInvitation(str(token, 'token', 2048))
  )
  ipcMain.handle(IPC.teamInviteAccept, (_e, token: unknown) =>
    teamClient.acceptInvitation(str(token, 'token', 2048))
  )
  ipcMain.handle(IPC.teamProjects, (_e, workspaceId: unknown) =>
    teamClient.listProjects(id(workspaceId, 'workspaceId'))
  )
  ipcMain.handle(IPC.teamProjectShare, (_e, workspaceId: unknown, input: unknown) => {
    const o = obj(input, 'input')
    return teamShareProject(id(workspaceId, 'workspaceId'), {
      projectId: o.projectId === undefined ? undefined : id(o.projectId, 'projectId'),
      title: optStr(o.title, 'title', 200)
    })
  })
  ipcMain.handle(IPC.teamProjectUpdate, (_e, projectId: unknown, patch: unknown) => {
    const o = obj(patch, 'patch')
    return teamClient.updateProject(id(projectId, 'projectId'), {
      title: o.title === undefined ? undefined : title(o.title, 'title'),
      description: o.description === undefined ? undefined : str(o.description, 'description', 2000)
    })
  })
  ipcMain.handle(IPC.teamProjectRemove, (_e, projectId: unknown) =>
    teamRemoveProject(id(projectId, 'projectId'))
  )
  ipcMain.handle(IPC.teamProjectMembers, (_e, projectId: unknown) =>
    teamClient.listProjectMembers(id(projectId, 'projectId'))
  )
  ipcMain.handle(
    IPC.teamProjectMemberSet,
    (_e, projectId: unknown, userId: unknown, input: unknown) => {
      const o = obj(input, 'input')
      const permissions = o.permissions === undefined ? [] : arr(o.permissions, 'permissions')
      return teamClient.setProjectMember(
        id(projectId, 'projectId'),
        positiveInt(userId, 'userId'),
        {
          role: oneOf(o.role, PROJECT_ROLES, 'role'),
          permissions: permissions.map((perm) => oneOf(perm, TEAM_PERMISSIONS, 'permissions'))
        }
      )
    }
  )
  ipcMain.handle(IPC.teamProjectMemberReset, (_e, projectId: unknown, userId: unknown) =>
    teamClient.resetProjectMember(id(projectId, 'projectId'), positiveInt(userId, 'userId'))
  )
  ipcMain.handle(IPC.teamPresence, (_e, projectId: unknown, input: unknown) => {
    const o = obj(input, 'input')
    return teamPresenceHeartbeat(id(projectId, 'projectId'), str(o.location, 'location', 200))
  })
  ipcMain.handle(IPC.teamPresenceLeave, (_e, projectId: unknown) =>
    teamPresenceLeave(id(projectId, 'projectId'))
  )
  ipcMain.handle(IPC.teamSync, () => teamSync())
  ipcMain.handle(IPC.teamResolve, (_e, projectId: unknown, resolution: unknown) =>
    teamResolveConflict(
      id(projectId, 'projectId'),
      oneOf(resolution, ['server', 'copy'] as const, 'resolution')
    )
  )
  ipcMain.handle(IPC.teamLocalProjects, () => teamLocalProjects())
  ipcMain.handle(IPC.teamLocalState, () => getTeamLocalState())
  ipcMain.handle(IPC.teamDownload, (_e, projectId: unknown) =>
    teamDownloadProject(id(projectId, 'projectId'))
  )
  ipcMain.handle(IPC.teamForget, (_e, projectId: unknown) =>
    teamForgetProject(id(projectId, 'projectId'))
  )
}
