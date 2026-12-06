import type {
  Annotation,
  AnnotationInput,
  BranchCreateInput,
  BranchMergeResult,
  BranchPatch,
  BranchScene,
  BranchSummary,
  Chapter,
  ChapterCreateInput,
  Character,
  CharacterInput,
  ChapterPatch,
  DailyStat,
  ExportOptions,
  ID,
  MoveDirection,
  Outline,
  PlotThread,
  PlotThreadChapter,
  PlotThreadInput,
  Project,
  ProjectCreateInput,
  ProjectPatch,
  ReplaceInput,
  ReplacePreview,
  ReplaceResult,
  ScriptBranch,
  ScriptLine,
  ScriptLineDraft,
  SearchResult,
  SearchInput,
  SnapshotDetail,
  SnapshotMeta,
  Snippet,
  SnippetInput,
  StatsOverview,
  Term,
  TermInput,
  Variable,
  VariableInput,
  WritingGoals
} from './types'
import type { BranchDiffSummary, BranchMergeDetail, BranchMergePreview, LineDiff } from './diff'
import type { AppSettings, SettingsPatch } from './settings'
import type { UpdateState } from './updater'
import type {
  CloudActionResult,
  CloudLoginInput,
  CloudProfileInput,
  CloudRegisterInput,
  CloudSettingsResult,
  CloudStatus,
  CloudSyncResult
} from './cloud'
import type {
  Team,
  TeamCreateInput,
  TeamInvitation,
  TeamInvitationPreview,
  TeamInviteInput,
  TeamLocalProject,
  TeamLocalState,
  TeamMember,
  TeamPatch,
  TeamPresenceInput,
  TeamPresenceViewer,
  TeamProject,
  TeamProjectMember,
  TeamProjectPatch,
  TeamProjectOverride,
  TeamRole,
  TeamShareInput,
  TeamSyncResult
} from './team'
import type {
  AIAnalyzeRequest,
  AIAnalyzeResult,
  AIChatRequest,
  AIChatStartResult,
  AIConnectionResult,
  AIFeatureConfig,
  AIFeatureKey,
  AIGenerateResult,
  AIModel,
  AIModelDiscoveryResult,
  AIModelInput,
  AIModelPatch,
  AIProvider,
  AIProviderInput,
  AIProviderPatch,
  AIRoleReportRequest,
  AIRoleReportResult,
  AIStreamEnvelope
} from './ai'

export const IPC = {
  projectList: 'project:list',
  projectCreate: 'project:create',
  projectUpdate: 'project:update',
  projectRemove: 'project:remove',
  projectExport: 'project:export',
  projectImport: 'project:import',
  chapterList: 'chapter:list',
  chapterCreate: 'chapter:create',
  chapterUpdate: 'chapter:update',
  chapterMove: 'chapter:move',
  chapterRemove: 'chapter:remove',
  characterList: 'character:list',
  characterCreate: 'character:create',
  characterUpdate: 'character:update',
  characterRemove: 'character:remove',
  variableList: 'variable:list',
  variableCreate: 'variable:create',
  variableUpdate: 'variable:update',
  variableRemove: 'variable:remove',
  projectLines: 'line:list-project',
  outlineGet: 'outline:get',
  outlineSave: 'outline:save',
  lineList: 'line:list',
  lineSave: 'line:save',
  snapshotList: 'snapshot:list',
  snapshotCreate: 'snapshot:create',
  snapshotGet: 'snapshot:get',
  snapshotRestore: 'snapshot:restore',
  snapshotRemove: 'snapshot:remove',
  branchList: 'branch:list',
  branchCreate: 'branch:create',
  branchUpdate: 'branch:update',
  branchRemove: 'branch:remove',
  branchSceneGet: 'branch:scene-get',
  branchSceneSave: 'branch:scene-save',
  branchDiff: 'branch:diff',
  branchDiffScene: 'branch:diff-scene',
  branchDiffMain: 'branch:diff-main',
  branchDiffSceneMain: 'branch:diff-scene-main',
  branchMergePreview: 'branch:merge-preview',
  branchMergeDetail: 'branch:merge-detail',
  branchMerge: 'branch:merge',
  searchSearch: 'search:search',
  searchPreviewReplace: 'search:preview-replace',
  searchReplace: 'search:replace',
  termList: 'term:list',
  termCreate: 'term:create',
  termUpdate: 'term:update',
  termRemove: 'term:remove',
  termReferences: 'term:references',
  threadList: 'thread:list',
  threadCreate: 'thread:create',
  threadUpdate: 'thread:update',
  threadRemove: 'thread:remove',
  threadLink: 'thread:link-scene',
  threadUnlink: 'thread:unlink-scene',
  annotationList: 'annotation:list',
  annotationCreate: 'annotation:create',
  annotationUpdate: 'annotation:update',
  annotationRemove: 'annotation:remove',
  snippetList: 'snippet:list',
  snippetCreate: 'snippet:create',
  snippetUpdate: 'snippet:update',
  snippetRemove: 'snippet:remove',
  snippetImport: 'snippet:import',
  snippetExport: 'snippet:export',
  statsOverview: 'stats:overview',
  statsDaily: 'stats:daily',
  statsGoals: 'stats:set-goals',
  scriptExport: 'export:script',
  aiProviderList: 'ai:provider-list',
  aiProviderCreate: 'ai:provider-create',
  aiProviderUpdate: 'ai:provider-update',
  aiProviderRemove: 'ai:provider-remove',
  aiProviderTest: 'ai:provider-test',
  aiProviderDiscover: 'ai:provider-discover',
  aiCredentialSet: 'ai:credential-set',
  aiCredentialHas: 'ai:credential-has',
  aiCredentialClear: 'ai:credential-clear',
  aiModelList: 'ai:model-list',
  aiModelAdd: 'ai:model-add',
  aiModelUpdate: 'ai:model-update',
  aiModelRemove: 'ai:model-remove',
  aiFeatureList: 'ai:feature-list',
  aiFeatureSet: 'ai:feature-set',
  aiFeatureClear: 'ai:feature-clear',
  aiChatStart: 'ai:chat-start',
  aiChatCancel: 'ai:chat-cancel',
  aiGenerate: 'ai:generate',
  aiAnalyze: 'ai:analyze',
  aiRoleReport: 'ai:role-report',
  aiStreamEvent: 'ai:stream-event',
  cloudStatus: 'cloud:status',
  cloudLogin: 'cloud:login',
  cloudRegister: 'cloud:register',
  cloudRegisterCode: 'cloud:register-code',
  cloudLogout: 'cloud:logout',
  cloudSync: 'cloud:sync',
  cloudResolveConflict: 'cloud:resolve-conflict',
  cloudUploadSettings: 'cloud:upload-settings',
  cloudDownloadSettings: 'cloud:download-settings',
  cloudUpdateProfile: 'cloud:update-profile',
  cloudEvent: 'cloud:event',
  teamList: 'team:list',
  teamCreate: 'team:create',
  teamUpdate: 'team:update',
  teamRemove: 'team:remove',
  teamTransfer: 'team:transfer',
  teamLeave: 'team:leave',
  teamMembers: 'team:members',
  teamMemberUpdate: 'team:member-update',
  teamMemberRemove: 'team:member-remove',
  teamInvite: 'team:invite',
  teamInvitations: 'team:invitations',
  teamInviteRevoke: 'team:invite-revoke',
  teamInvitePreview: 'team:invite-preview',
  teamInviteAccept: 'team:invite-accept',
  teamProjects: 'team:projects',
  teamProjectShare: 'team:project-share',
  teamProjectUpdate: 'team:project-update',
  teamProjectRemove: 'team:project-remove',
  teamProjectMembers: 'team:project-members',
  teamProjectMemberSet: 'team:project-member-set',
  teamProjectMemberReset: 'team:project-member-reset',
  teamPresence: 'team:presence',
  teamPresenceLeave: 'team:presence-leave',
  teamSync: 'team:sync',
  teamResolve: 'team:resolve',
  teamLocalProjects: 'team:local-projects',
  teamLocalState: 'team:local-state',
  teamDownload: 'team:download',
  teamForget: 'team:forget',
  teamEvent: 'team:event',
  settingsGet: 'settings:get',
  settingsUpdate: 'settings:update',
  backupList: 'backup:list',
  backupStatus: 'backup:status',
  backupCreate: 'backup:create',
  backupRemove: 'backup:remove',
  backupRemoveMany: 'backup:remove-many',
  backupRestore: 'backup:restore',
  backupOpenFolder: 'backup:open-folder',
  fontsList: 'fonts:list',
  updaterCheck: 'updater:check',
  updaterDownload: 'updater:download',
  updaterInstall: 'updater:install',
  updaterState: 'updater:state',
  updaterEvent: 'updater:event',
  flushRequest: 'app:flush-request',
  flushResult: 'app:flush-result',
  menuCommand: 'app:menu-command',
  toggleFullScreen: 'app:toggle-full-screen'
} as const

export type MenuCommand =
  | 'newProject'
  | 'importProject'
  | 'save'
  | 'exportProject'
  | 'zoomIn'
  | 'zoomOut'
  | 'zoomReset'
  | 'undo'
  | 'redo'
  | 'find'
  | 'focusMode'
  | 'commandPalette'

export interface RestoreResult {
  chapter: Chapter
  lines: ScriptLine[]
}

export type BackupKind = 'auto' | 'manual' | 'before_restore'

export interface BackupInfo {
  /** File name inside the backups folder; operations accept only this name. */
  name: string
  kind: BackupKind
  createdAt: number
  size: number
}

export interface BackupStatus {
  total: number
  totalSize: number
  lastBackupAt: number | null
  busy: boolean
}

export interface KoyomiraApi {
  platform: string
  projects: {
    list(): Promise<Project[]>
    create(input: ProjectCreateInput): Promise<Project>
    update(id: ID, patch: ProjectPatch): Promise<Project>
    remove(id: ID): Promise<void>
    /** Opens a save dialog; resolves false if the user cancels. */
    exportToFile(id: ID): Promise<boolean>
    /** Opens a file dialog and imports as a new project; resolves null if the user cancels. */
    importFromFile(): Promise<Project | null>
  }
  chapters: {
    list(projectId: ID): Promise<Chapter[]>
    create(input: ChapterCreateInput): Promise<Chapter>
    update(id: ID, patch: ChapterPatch): Promise<Chapter>
    move(id: ID, direction: MoveDirection): Promise<void>
    remove(id: ID): Promise<void>
  }
  characters: {
    list(projectId: ID): Promise<Character[]>
    create(projectId: ID, input: CharacterInput): Promise<Character>
    update(id: ID, input: CharacterInput): Promise<Character>
    remove(id: ID): Promise<void>
  }
  variables: {
    list(projectId: ID): Promise<Variable[]>
    create(projectId: ID, input: VariableInput): Promise<Variable>
    update(id: ID, input: VariableInput): Promise<Variable>
    remove(id: ID): Promise<void>
  }
  outlines: {
    get(projectId: ID): Promise<Outline | null>
    save(projectId: ID, content: string): Promise<Outline>
  }
  lines: {
    list(chapterId: ID): Promise<ScriptLine[]>
    save(chapterId: ID, lines: ScriptLineDraft[]): Promise<Chapter>
    /** All lines of a project, for the flow chart. */
    listProject(projectId: ID): Promise<ScriptLine[]>
  }
  snapshots: {
    list(chapterId: ID): Promise<SnapshotMeta[]>
    get(snapshotId: ID): Promise<SnapshotDetail>
    create(chapterId: ID): Promise<SnapshotMeta>
    restore(snapshotId: ID): Promise<RestoreResult>
    remove(snapshotId: ID): Promise<void>
  }
  branches: {
    list(projectId: ID): Promise<BranchSummary[]>
    create(projectId: ID, input: BranchCreateInput): Promise<ScriptBranch>
    update(id: ID, patch: BranchPatch): Promise<ScriptBranch>
    remove(id: ID): Promise<void>
    /** The branch's copy of a scene; scenes added after the branch starts from current main. */
    getScene(branchId: ID, chapterId: ID): Promise<BranchScene>
    saveScene(branchId: ID, chapterId: ID, lines: ScriptLineDraft[]): Promise<void>
    diff(branchId: ID): Promise<BranchDiffSummary>
    diffScene(branchId: ID, chapterId: ID): Promise<LineDiff[]>
    /** Main → branch comparison for the same scenes. */
    diffAgainstMain(branchId: ID): Promise<BranchDiffSummary>
    diffSceneAgainstMain(branchId: ID, chapterId: ID): Promise<LineDiff[]>
    mergePreview(branchId: ID): Promise<BranchMergePreview>
    mergeDetail(branchId: ID, chapterId: ID): Promise<BranchMergeDetail>
    merge(
      branchId: ID,
      chapterIds: ID[],
      resolutions: Partial<Record<ID, 'main' | 'branch'>>
    ): Promise<BranchMergeResult>
  }
  search: {
    search(input: SearchInput): Promise<SearchResult[]>
    /** What `replace` would change, computed from the saved script. */
    previewReplace(input: ReplaceInput): Promise<ReplacePreview>
    /** Saves a snapshot of every affected scene, then replaces in one transaction. */
    replace(input: ReplaceInput): Promise<ReplaceResult>
  }
  terms: {
    list(projectId: ID): Promise<Term[]>
    create(projectId: ID, input: TermInput): Promise<Term>
    update(id: ID, input: TermInput): Promise<Term>
    remove(id: ID): Promise<void>
    /** Every place the project text mentions the term; save pending edits first. */
    references(id: ID): Promise<SearchResult[]>
  }
  threads: {
    list(projectId: ID): Promise<PlotThread[]>
    create(projectId: ID, input: PlotThreadInput): Promise<PlotThread>
    update(id: ID, input: PlotThreadInput): Promise<PlotThread>
    remove(id: ID): Promise<void>
    /** Marks a scene as related to the thread. */
    linkScene(threadId: ID, chapterId: ID): Promise<PlotThreadChapter>
    unlinkScene(linkId: ID): Promise<void>
  }
  annotations: {
    list(projectId: ID): Promise<Annotation[]>
    /** The line is looked up in the database, so save the scene first. */
    create(projectId: ID, chapterId: ID, input: AnnotationInput): Promise<Annotation>
    update(id: ID, input: AnnotationInput): Promise<Annotation>
    remove(id: ID): Promise<void>
  }
  snippets: {
    list(projectId: ID): Promise<Snippet[]>
    create(projectId: ID, input: SnippetInput): Promise<Snippet>
    update(id: ID, input: SnippetInput): Promise<Snippet>
    remove(id: ID): Promise<void>
    /** Opens a file dialog; resolves null if the user cancels. */
    importFromFile(projectId: ID): Promise<Snippet[] | null>
    /** Opens a save dialog; resolves false if the user cancels. */
    exportToFile(projectId: ID): Promise<boolean>
  }
  stats: {
    overview(projectId: ID): Promise<StatsOverview>
    /** The last `days` days, oldest first, including days without writing. */
    daily(projectId: ID, days: number): Promise<DailyStat[]>
    setGoals(projectId: ID, goals: WritingGoals): Promise<Project>
  }
  exports: {
    /** Opens a save dialog; resolves false if the user cancels. */
    script(projectId: ID, options: ExportOptions): Promise<boolean>
  }
  settings: {
    get(): Promise<AppSettings>
    update(patch: SettingsPatch): Promise<AppSettings>
  }
  ai: {
    providers: {
      list(): Promise<AIProvider[]>
      create(input: AIProviderInput): Promise<AIProvider>
      update(id: ID, patch: AIProviderPatch): Promise<AIProvider>
      remove(id: ID): Promise<void>
      test(id: ID): Promise<AIConnectionResult>
      /** Fetches `/models`, stores the result and returns the provider's current models. */
      discoverModels(id: ID): Promise<AIModelDiscoveryResult>
    }
    credentials: {
      set(id: ID, apiKey: string): Promise<void>
      has(id: ID): Promise<boolean>
      clear(id: ID): Promise<void>
    }
    models: {
      list(providerId?: ID): Promise<AIModel[]>
      add(providerId: ID, input: AIModelInput): Promise<AIModel>
      update(id: ID, patch: AIModelPatch): Promise<AIModel>
      remove(id: ID): Promise<void>
    }
    features: {
      list(): Promise<AIFeatureConfig[]>
      set(
        feature: AIFeatureKey,
        input: {
          providerId: ID | null
          modelId: string | null
          parameters?: Record<string, unknown>
        }
      ): Promise<AIFeatureConfig>
      clear(feature: AIFeatureKey): Promise<void>
    }
    chat: {
      start(request: AIChatRequest): Promise<AIChatStartResult>
      cancel(requestId: string): Promise<void>
      /** All chunks for all requests; filter by requestId. Returns an unsubscribe function. */
      onEvent(callback: (envelope: AIStreamEnvelope) => void): () => void
    }
    /** Non-streaming generation for tools, analysis and role tasks. */
    generate(request: AIChatRequest): Promise<AIGenerateResult>
    /** Structured, Zod-validated project analysis. */
    analyze(request: AIAnalyzeRequest): Promise<AIAnalyzeResult>
    /** Structured character report for the role-analysis page. */
    roleReport(request: AIRoleReportRequest): Promise<AIRoleReportResult>
  }
  cloud: {
    status(): Promise<CloudStatus>
    login(input: CloudLoginInput): Promise<CloudStatus>
    register(input: CloudRegisterInput): Promise<CloudStatus>
    registerCode(email: string): Promise<CloudActionResult>
    logout(): Promise<CloudStatus>
    sync(): Promise<CloudSyncResult>
    resolveConflict(cloudId: string, resolution: 'cloud' | 'local'): Promise<CloudSyncResult>
    uploadSettings(): Promise<CloudSettingsResult>
    downloadSettings(): Promise<CloudSettingsResult>
    updateProfile(input: CloudProfileInput): Promise<CloudStatus>
    /** All cloud status changes. Returns an unsubscribe function. */
    onEvent(callback: (status: CloudStatus) => void): () => void
  }
  team: {
    list(): Promise<Team[]>
    create(input: TeamCreateInput): Promise<Team>
    update(id: ID, patch: TeamPatch): Promise<Team>
    remove(id: ID): Promise<void>
    transfer(id: ID, userId: number): Promise<Team>
    leave(id: ID): Promise<void>
    members(id: ID): Promise<TeamMember[]>
    updateMember(id: ID, userId: number, role: TeamRole): Promise<void>
    removeMember(id: ID, userId: number): Promise<void>
    /** Sends an invitation mail, or creates an invitation link when no email is given. */
    invite(id: ID, input: TeamInviteInput): Promise<TeamInvitation>
    invitations(id: ID): Promise<TeamInvitation[]>
    revokeInvitation(id: ID, invitationId: ID): Promise<void>
    /** The token may be an invitation code or a whole invitation link. */
    previewInvitation(token: string): Promise<TeamInvitationPreview>
    acceptInvitation(token: string): Promise<Team>
    projects(id: ID): Promise<TeamProject[]>
    /** Shares a local project with the team, or creates an empty team project. */
    shareProject(id: ID, input: TeamShareInput): Promise<TeamProject>
    updateProject(projectId: ID, patch: TeamProjectPatch): Promise<TeamProject>
    /** Deletes the project for the whole team, together with the local copy. */
    removeProject(projectId: ID): Promise<void>
    projectMembers(projectId: ID): Promise<TeamProjectMember[]>
    setProjectMember(
      projectId: ID,
      userId: number,
      input: TeamProjectOverride
    ): Promise<TeamProjectOverride>
    resetProjectMember(projectId: ID, userId: number): Promise<void>
    /** Records that the user is viewing `location` and returns everyone reading the project. */
    presence(projectId: ID, input: TeamPresenceInput): Promise<TeamPresenceViewer[]>
    /** Removes the user's presence right away instead of waiting for it to expire. */
    leavePresence(projectId: ID): Promise<void>
    sync(): Promise<TeamSyncResult>
    /** 'server' discards the local changes; 'copy' keeps them as a personal project first. */
    resolve(projectId: ID, resolution: 'server' | 'copy'): Promise<TeamSyncResult>
    /** Local projects linked to the current server's teams. */
    localProjects(): Promise<TeamLocalProject[]>
    localState(): Promise<TeamLocalState>
    /** Downloads a project again after it was removed locally. */
    download(projectId: ID): Promise<TeamSyncResult>
    /** Removes the local copy of a team project; the team copy is untouched. */
    forget(projectId: ID): Promise<void>
    /** Team sync state changes. Returns an unsubscribe function. */
    onEvent(callback: (state: TeamLocalState) => void): () => void
  }
  backups: {
    list(): Promise<BackupInfo[]>
    status(): Promise<BackupStatus>
    create(): Promise<BackupInfo>
    remove(name: string): Promise<void>
    removeMany(names: string[]): Promise<void>
    /** Creates a safety backup, replaces the database and restarts the app. */
    restore(name: string): Promise<void>
    openFolder(): Promise<void>
  }
  fonts: {
    /** Family names installed on the system, sorted; `refresh` rescans after a font install. */
    list(refresh?: boolean): Promise<string[]>
  }
  updater: {
    state(): Promise<UpdateState>
    /** Asks the main process to look for a newer release. */
    check(): Promise<void>
    download(): Promise<void>
    /** Saves pending edits first; nothing is installed when that fails. */
    install(): Promise<void>
    /** Every state change. Returns an unsubscribe function. */
    onState(callback: (state: UpdateState) => void): () => void
  }
  app: {
    /** Handler resolves true when the window may close. Returns an unsubscribe function. */
    onFlushRequest(handler: () => Promise<boolean>): () => void
    /** Application menu clicks. Returns an unsubscribe function. */
    onMenuCommand(handler: (command: MenuCommand) => void): () => void
    /** Toggles the native window full screen. */
    toggleFullScreen(): Promise<boolean>
  }
}
