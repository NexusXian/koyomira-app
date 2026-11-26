import { create } from 'zustand'
import type {
  Chapter,
  ChapterCreateInput,
  ChapterPatch,
  Character,
  CharacterInput,
  ExportOptions,
  ID,
  MoveDirection,
  Project,
  ScriptLineDraft,
  SnapshotMeta,
  Variable,
  VariableInput,
  WritingGoals
} from '../../../shared/types'
import { useHistory, type LineChange } from './history'
import { useOutline } from './outline'
import { askText } from './prompt'
import { t } from './settings'

const SAVE_DEBOUNCE_MS = 1000

export type SaveStatus = 'saved' | 'pending' | 'saving' | 'error'

interface WorkspaceState {
  projects: Project[]
  activeProjectId: ID | null
  chapters: Chapter[]
  characters: Character[]
  variables: Variable[]
  activeChapterId: ID | null
  lines: ScriptLineDraft[]
  snapshots: SnapshotMeta[]
  saveStatus: SaveStatus
  error: string | null
  /** Line the editor should scroll to and focus; focusSeq bumps on every request. */
  focusLine: ID | null
  focusSeq: number

  loadProjects(): Promise<void>
  createProject(title: string): Promise<void>
  renameProject(id: ID, title: string): Promise<void>
  removeProject(id: ID): Promise<void>
  openProject(id: ID): Promise<void>
  importProject(): Promise<boolean>
  exportProject(id: ID): Promise<void>
  exportScript(options: ExportOptions): Promise<boolean>
  setGoals(goals: WritingGoals): Promise<void>

  createChapter(input: Omit<ChapterCreateInput, 'projectId'>): Promise<void>
  renameChapter(id: ID, title: string): Promise<void>
  moveChapter(id: ID, direction: MoveDirection): Promise<void>
  removeChapter(id: ID): Promise<void>
  openChapter(id: ID | null): Promise<void>
  updateSceneMarkers(
    id: ID,
    patch: Pick<ChapterPatch, 'endingType' | 'endingName' | 'routeName'>
  ): Promise<boolean>
  updateChapter(id: ID, patch: ChapterPatch): Promise<boolean>
  /** Moves a node to `toIndex` among its siblings through the existing up/down moves. */
  reorderChapter(id: ID, toIndex: number): Promise<void>
  refreshChapters(): Promise<void>
  /** Replaces the open scene's lines with the saved ones, e.g. after a global replace. */
  reloadActiveLines(): Promise<void>
  requestFocusLine(lineId: ID | null): void

  createCharacter(input: CharacterInput): Promise<boolean>
  updateCharacter(id: ID, input: CharacterInput): Promise<boolean>
  removeCharacter(id: ID): Promise<void>

  createVariable(input: VariableInput): Promise<boolean>
  updateVariable(id: ID, input: VariableInput): Promise<boolean>
  removeVariable(id: ID): Promise<void>

  setLines(lines: ScriptLineDraft[], change?: LineChange): void
  flush(): Promise<boolean>

  createSnapshot(): Promise<void>
  restoreSnapshot(id: ID): Promise<void>
  removeSnapshot(id: ID): Promise<void>
  clearError(): void
}

let saveTimer: ReturnType<typeof setTimeout> | null = null
let inFlight: Promise<boolean> | null = null
// Incremented on every edit so a save only marks "saved" if nothing changed meanwhile.
let editSeq = 0

export const useWorkspace = create<WorkspaceState>((set, get) => {
  const fail = (err: unknown): void => {
    set({ error: err instanceof Error ? err.message : String(err) })
  }

  const refreshChapters = async (): Promise<void> => {
    const projectId = get().activeProjectId
    if (projectId) set({ chapters: await window.api.chapters.list(projectId) })
  }

  const refreshSnapshots = async (): Promise<void> => {
    const chapterId = get().activeChapterId
    set({ snapshots: chapterId ? await window.api.snapshots.list(chapterId) : [] })
  }

  const writeLines = async (): Promise<boolean> => {
    const { activeChapterId: chapterId, lines } = get()
    if (!chapterId) return true
    const seq = editSeq
    set({ saveStatus: 'saving' })
    try {
      const chapter = await window.api.lines.save(chapterId, lines)
      set((s) => ({
        chapters: s.chapters.map((c) => (c.id === chapter.id ? chapter : c)),
        saveStatus: seq === editSeq ? 'saved' : 'pending'
      }))
      return true
    } catch (err) {
      set({ saveStatus: 'error' })
      fail(err)
      return false
    }
  }

  const guarded = async <T>(fn: () => Promise<T>): Promise<T | undefined> => {
    try {
      return await fn()
    } catch (err) {
      fail(err)
      return undefined
    }
  }

  return {
    projects: [],
    activeProjectId: null,
    chapters: [],
    characters: [],
    variables: [],
    activeChapterId: null,
    lines: [],
    snapshots: [],
    saveStatus: 'saved',
    error: null,
    focusLine: null,
    focusSeq: 0,

    loadProjects: () =>
      guarded(async () => set({ projects: await window.api.projects.list() })).then(() => {}),

    createProject: (title) =>
      guarded(async () => {
        const project = await window.api.projects.create({ title })
        set((s) => ({ projects: [project, ...s.projects] }))
        await get().openProject(project.id)
      }).then(() => {}),

    renameProject: (id, title) =>
      guarded(async () => {
        const project = await window.api.projects.update(id, { title })
        set((s) => ({ projects: s.projects.map((p) => (p.id === id ? project : p)) }))
      }).then(() => {}),

    removeProject: (id) =>
      guarded(async () => {
        if (get().activeProjectId === id) {
          if (!(await get().flush())) return
          set({
            activeProjectId: null,
            chapters: [],
            characters: [],
            variables: [],
            activeChapterId: null,
            lines: [],
            snapshots: []
          })
        }
        useOutline.getState().discard(id)
        useHistory.getState().clear()
        await window.api.projects.remove(id)
        set((s) => ({ projects: s.projects.filter((p) => p.id !== id) }))
      }).then(() => {}),

    openProject: (id) =>
      guarded(async () => {
        if (!(await get().flush())) return
        useHistory.getState().clear()
        const [chapters, characters, variables] = await Promise.all([
          window.api.chapters.list(id),
          window.api.characters.list(id),
          window.api.variables.list(id)
        ])
        set({
          activeProjectId: id,
          chapters,
          characters,
          variables,
          activeChapterId: null,
          lines: [],
          snapshots: []
        })
      }).then(() => {}),

    importProject: async () => {
      const imported = await guarded(async () => {
        const project = await window.api.projects.importFromFile()
        if (!project) return false
        set((s) => ({ projects: [project, ...s.projects] }))
        await get().openProject(project.id)
        return true
      })
      return imported ?? false
    },

    exportProject: (id) =>
      guarded(async () => {
        // Export reads lines and the outline from the database.
        const [lines, outline] = await Promise.all([get().flush(), useOutline.getState().flush()])
        if (!lines || !outline) return
        await window.api.projects.exportToFile(id)
      }).then(() => {}),

    exportScript: async (options) => {
      const projectId = get().activeProjectId
      if (!projectId) return false
      // The file is written from the database.
      if (!(await get().flush())) return false
      return (await guarded(() => window.api.exports.script(projectId, options))) ?? false
    },

    setGoals: (goals) =>
      guarded(async () => {
        const projectId = get().activeProjectId
        if (!projectId) return
        const project = await window.api.stats.setGoals(projectId, goals)
        set((s) => ({ projects: s.projects.map((p) => (p.id === project.id ? project : p)) }))
      }).then(() => {}),

    createChapter: (input) =>
      guarded(async () => {
        const projectId = get().activeProjectId
        if (!projectId) return
        const chapter = await window.api.chapters.create({ ...input, projectId })
        await refreshChapters()
        if (chapter.kind === 'scene') await get().openChapter(chapter.id)
      }).then(() => {}),

    renameChapter: (id, title) =>
      guarded(async () => {
        const chapter = await window.api.chapters.update(id, { title })
        set((s) => ({ chapters: s.chapters.map((c) => (c.id === id ? chapter : c)) }))
      }).then(() => {}),

    moveChapter: (id, direction) =>
      guarded(async () => {
        await window.api.chapters.move(id, direction)
        await refreshChapters()
      }).then(() => {}),

    reorderChapter: (id, toIndex) =>
      guarded(async () => {
        const node = get().chapters.find((c) => c.id === id)
        if (!node) return
        const siblings = get()
          .chapters.filter((c) => c.parentId === node.parentId)
          .sort((a, b) => a.orderIndex - b.orderIndex)
        const from = siblings.findIndex((c) => c.id === id)
        const target = Math.max(0, Math.min(siblings.length - 1, toIndex))
        if (from < 0 || target === from) return
        const direction = target > from ? 'down' : 'up'
        for (let i = Math.abs(target - from); i > 0; i--) {
          await window.api.chapters.move(id, direction)
        }
        await refreshChapters()
      }).then(() => {}),

    removeChapter: (id) =>
      guarded(async () => {
        const { chapters, activeChapterId } = get()
        const removed = collectDescendants(chapters, id)
        if (activeChapterId && removed.has(activeChapterId)) {
          if (saveTimer) clearTimeout(saveTimer)
          saveTimer = null
          await inFlight
          set({ activeChapterId: null, lines: [], snapshots: [], saveStatus: 'saved' })
        }
        useHistory.getState().drop(removed)
        await window.api.chapters.remove(id)
        await refreshChapters()
      }).then(() => {}),

    openChapter: (id) =>
      guarded(async () => {
        if (id === get().activeChapterId) return
        if (!(await get().flush())) return
        const lines = id ? await window.api.lines.list(id) : []
        set({ activeChapterId: id, lines, saveStatus: 'saved', focusLine: null })
        useHistory.getState().setChapter(id)
        await refreshSnapshots()
      }).then(() => {}),

    updateSceneMarkers: async (id, patch) => get().updateChapter(id, patch),

    updateChapter: async (id, patch) => {
      const updated = await guarded(async () => {
        const chapter = await window.api.chapters.update(id, patch)
        set((s) => ({ chapters: s.chapters.map((c) => (c.id === id ? chapter : c)) }))
        return true
      })
      return updated ?? false
    },

    refreshChapters: () => refreshChapters(),

    reloadActiveLines: async () => {
      const chapterId = get().activeChapterId
      if (!chapterId) return
      const lines = await window.api.lines.list(chapterId)
      if (get().activeChapterId !== chapterId) return
      set({ lines, saveStatus: 'saved' })
    },

    requestFocusLine: (lineId) => set((s) => ({ focusLine: lineId, focusSeq: s.focusSeq + 1 })),

    createCharacter: async (input) => {
      const projectId = get().activeProjectId
      if (!projectId) return false
      const created = await guarded(async () => {
        const character = await window.api.characters.create(projectId, input)
        set((s) => ({ characters: [...s.characters, character] }))
        return true
      })
      return created ?? false
    },

    updateCharacter: async (id, input) => {
      const updated = await guarded(async () => {
        const character = await window.api.characters.update(id, input)
        set((s) => ({ characters: s.characters.map((c) => (c.id === id ? character : c)) }))
        return true
      })
      return updated ?? false
    },

    removeCharacter: (id) =>
      guarded(async () => {
        // Save first so pending edits don't re-insert the deleted speaker.
        if (!(await get().flush())) return
        await window.api.characters.remove(id)
        dropActiveHistory()
        set((s) => ({
          characters: s.characters.filter((c) => c.id !== id),
          lines: s.lines.map((l) =>
            l.characterId === id ? { ...l, characterId: null, monologue: false } : l
          )
        }))
      }).then(() => {}),

    createVariable: async (input) => {
      const projectId = get().activeProjectId
      if (!projectId) return false
      const created = await guarded(async () => {
        const variable = await window.api.variables.create(projectId, input)
        set((s) => ({ variables: [...s.variables, variable] }))
        return true
      })
      return created ?? false
    },

    updateVariable: async (id, input) => {
      const updated = await guarded(async () => {
        const variable = await window.api.variables.update(id, input)
        set((s) => ({ variables: s.variables.map((v) => (v.id === id ? variable : v)) }))
        return true
      })
      return updated ?? false
    },

    removeVariable: (id) =>
      guarded(async () => {
        // Main strips the variable's rules from saved lines, so save first and reload after.
        if (!(await get().flush())) return
        await window.api.variables.remove(id)
        dropActiveHistory()
        const chapterId = get().activeChapterId
        const lines = chapterId ? await window.api.lines.list(chapterId) : []
        set((s) => ({
          variables: s.variables.filter((v) => v.id !== id),
          lines: chapterId === s.activeChapterId ? lines : s.lines
        }))
      }).then(() => {}),

    setLines: (lines, change) => {
      const { activeChapterId } = get()
      if (activeChapterId && change?.record !== false) {
        useHistory.getState().record({
          action: change?.action ?? 'edit',
          lineId: change?.lineId ?? null,
          key: change?.key ?? null,
          before: get().lines,
          after: lines
        })
      }
      editSeq++
      set({ lines, saveStatus: 'pending' })
      if (saveTimer) clearTimeout(saveTimer)
      saveTimer = setTimeout(() => {
        saveTimer = null
        void get().flush()
      }, SAVE_DEBOUNCE_MS)
    },

    flush: async () => {
      if (saveTimer) {
        clearTimeout(saveTimer)
        saveTimer = null
      }
      if (inFlight) await inFlight
      if (get().saveStatus === 'saved') return true
      inFlight = writeLines()
      try {
        return await inFlight
      } finally {
        inFlight = null
      }
    },

    createSnapshot: () =>
      guarded(async () => {
        const chapterId = get().activeChapterId
        if (!chapterId || !(await get().flush())) return
        await window.api.snapshots.create(chapterId)
        await refreshSnapshots()
      }).then(() => {}),

    restoreSnapshot: (id) =>
      guarded(async () => {
        if (!(await get().flush())) return
        const { chapter, lines } = await window.api.snapshots.restore(id)
        if (get().activeChapterId !== chapter.id) return
        const history = useHistory.getState()
        history.setChapter(chapter.id)
        history.record({
          action: 'restore',
          lineId: null,
          key: null,
          before: get().lines,
          after: lines
        })
        set((s) => ({
          lines,
          saveStatus: 'saved',
          chapters: s.chapters.map((c) => (c.id === chapter.id ? chapter : c))
        }))
        await refreshSnapshots()
      }).then(() => {}),

    removeSnapshot: (id) =>
      guarded(async () => {
        await window.api.snapshots.remove(id)
        set((s) => ({ snapshots: s.snapshots.filter((snap) => snap.id !== id) }))
      }).then(() => {}),

    clearError: () => set({ error: null })
  }
})

function collectDescendants(chapters: Chapter[], rootId: ID): Set<ID> {
  const ids = new Set<ID>([rootId])
  let grew = true
  while (grew) {
    grew = false
    for (const c of chapters) {
      if (c.parentId && ids.has(c.parentId) && !ids.has(c.id)) {
        ids.add(c.id)
        grew = true
      }
    }
  }
  return ids
}

function dropActiveHistory(): void {
  const { activeChapterId } = useWorkspace.getState()
  if (activeChapterId) useHistory.getState().drop([activeChapterId])
}

/** Asks for a name and creates the project; resolves true if one was created. */
export async function promptNewProject(): Promise<boolean> {
  const title = await askText(t('project.newPrompt'))
  if (!title) return false
  await useWorkspace.getState().createProject(title)
  return true
}
