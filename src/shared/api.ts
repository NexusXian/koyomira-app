import type {
  Chapter,
  ChapterCreateInput,
  Character,
  CharacterInput,
  ChapterPatch,
  ID,
  MoveDirection,
  Outline,
  Project,
  ProjectCreateInput,
  ProjectPatch,
  ScriptLine,
  ScriptLineDraft,
  SnapshotMeta,
  Variable,
  VariableInput
} from './types'
import type { AppSettings } from './settings'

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
  snapshotRestore: 'snapshot:restore',
  snapshotRemove: 'snapshot:remove',
  settingsGet: 'settings:get',
  settingsUpdate: 'settings:update',
  flushRequest: 'app:flush-request',
  flushResult: 'app:flush-result',
  menuCommand: 'app:menu-command'
} as const

export type MenuCommand =
  'newProject' | 'importProject' | 'save' | 'exportProject' | 'zoomIn' | 'zoomOut' | 'zoomReset'

export interface RestoreResult {
  chapter: Chapter
  lines: ScriptLine[]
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
    create(chapterId: ID): Promise<SnapshotMeta>
    restore(snapshotId: ID): Promise<RestoreResult>
    remove(snapshotId: ID): Promise<void>
  }
  settings: {
    get(): Promise<AppSettings>
    update(patch: Partial<AppSettings>): Promise<AppSettings>
  }
  app: {
    /** Handler resolves true when the window may close. Returns an unsubscribe function. */
    onFlushRequest(handler: () => Promise<boolean>): () => void
    /** Application menu clicks. Returns an unsubscribe function. */
    onMenuCommand(handler: (command: MenuCommand) => void): () => void
  }
}
