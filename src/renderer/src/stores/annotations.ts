import { create } from 'zustand'
import type { Annotation, AnnotationInput, ID, ScriptLineDraft } from '../../../shared/types'
import { reportError } from './terms'
import { useWorkspace } from './workspace'

const QUOTE_MAX_LENGTH = 300

// Latest save request per note; a slower earlier answer must not overwrite a later one.
const saveSeq = new Map<ID, number>()

interface ShowOptions {
  /** The editor was asked for a new note, so the new note's field takes focus. */
  compose?: boolean
  /** Note to draw attention to in the expanded notes. */
  focusId?: ID | null
}

interface AnnotationsState {
  annotations: Annotation[]
  /** Project the list belongs to; null until a project is opened. */
  projectId: ID | null
  /** Line whose notes are expanded under it in the editor. */
  openLineId: ID | null
  focusId: ID | null
  composing: boolean
  load(projectId: ID): Promise<void>
  /** Attaches a note to `line`; the scene is saved first because main checks the line exists. */
  create(chapterId: ID, line: ScriptLineDraft, body: string): Promise<boolean>
  update(id: ID, patch: Partial<AnnotationInput>): Promise<boolean>
  remove(id: ID): Promise<void>
  toggleStatus(id: ID): Promise<void>
  /** Expands the notes of `lineId`, or collapses them when null or already open. */
  show(lineId: ID | null, options?: ShowOptions): void
}

/** The line's own words, kept with the note so it can be found again after the line is deleted. */
export function lineQuote(line: ScriptLineDraft): string {
  return (line.content || line.jumpNote || '').trim().slice(0, QUOTE_MAX_LENGTH)
}

export const useAnnotations = create<AnnotationsState>((set, get) => {
  const guarded = async (fn: () => Promise<unknown>): Promise<boolean> => {
    try {
      await fn()
      return true
    } catch (err) {
      reportError(err)
      return false
    }
  }
  const patchInput = (patch: Partial<AnnotationInput>, current: Annotation): AnnotationInput => ({
    body: patch.body ?? current.body,
    status: patch.status ?? current.status,
    lineId: patch.lineId !== undefined ? patch.lineId : current.lineId,
    quote: patch.quote ?? current.quote,
    linkChapterId: patch.linkChapterId !== undefined ? patch.linkChapterId : current.linkChapterId
  })
  return {
    annotations: [],
    projectId: null,
    openLineId: null,
    focusId: null,
    composing: false,

    load: async (projectId) => {
      try {
        const annotations = await window.api.annotations.list(projectId)
        if (useWorkspace.getState().activeProjectId === projectId) {
          set({ annotations, projectId })
        }
      } catch (err) {
        reportError(err)
      }
    },

    create: async (chapterId, line, body) => {
      const projectId = useWorkspace.getState().activeProjectId
      if (!projectId || useWorkspace.getState().activeBranchId) return false
      if (!(await useWorkspace.getState().flush())) return false
      return guarded(async () => {
        const annotation = await window.api.annotations.create(projectId, chapterId, {
          body,
          status: 'open',
          lineId: line.id,
          quote: lineQuote(line),
          linkChapterId: null
        })
        set((s) => ({ annotations: [...s.annotations, annotation] }))
      })
    },

    update: async (id, patch) => {
      const current = get().annotations.find((a) => a.id === id)
      if (!current) return false
      if (patch.lineId !== undefined && patch.lineId !== current.lineId) {
        if (!(await useWorkspace.getState().flush())) return false
      }
      // Merged at once: an edit started before this one is saved then sends the newer text.
      const seq = (saveSeq.get(id) ?? 0) + 1
      saveSeq.set(id, seq)
      const replace = (annotation: Annotation): void =>
        set((s) => ({ annotations: s.annotations.map((a) => (a.id === id ? annotation : a)) }))
      replace({ ...current, ...patch })
      try {
        const saved = await window.api.annotations.update(id, patchInput(patch, current))
        if (saveSeq.get(id) === seq) replace(saved)
        return true
      } catch (err) {
        if (saveSeq.get(id) === seq) replace(current)
        reportError(err)
        return false
      }
    },

    remove: (id) =>
      guarded(async () => {
        await window.api.annotations.remove(id)
        set((s) => ({ annotations: s.annotations.filter((a) => a.id !== id) }))
      }).then(() => {}),

    toggleStatus: async (id) => {
      const current = get().annotations.find((a) => a.id === id)
      if (current) await get().update(id, { status: current.status === 'done' ? 'open' : 'done' })
    },

    show: (lineId, options) =>
      set((s) => {
        const collapse =
          lineId === null || (s.openLineId === lineId && !options?.compose && !options?.focusId)
        return collapse
          ? { openLineId: null, focusId: null, composing: false }
          : {
              openLineId: lineId,
              focusId: options?.focusId ?? null,
              composing: Boolean(options?.compose)
            }
      })
  }
})

// Line ids of the open scene as last saved, to tell lines coming or going from a text edit.
let savedLineKey = ''

// The notes belong to a line of the open scene, so they close when the scene changes. Whether a
// note still has its line is computed by main, so the notes are read again once lines come or go.
useWorkspace.subscribe((s, prev) => {
  const lineKey = (): string => s.lines.map((l) => l.id).join()
  if (s.activeChapterId !== prev.activeChapterId) {
    savedLineKey = lineKey()
    if (useAnnotations.getState().openLineId !== null) {
      useAnnotations.setState({ openLineId: null, focusId: null, composing: false })
    }
    return
  }
  // Edited lines are saved after a pause; restored or reloaded ones arrive saved.
  const justSaved = s.saveStatus === 'saved' && prev.saveStatus !== 'saved'
  const replaced = s.saveStatus === 'saved' && s.lines !== prev.lines
  if (!justSaved && !replaced) return
  const key = lineKey()
  if (key === savedLineKey) return
  savedLineKey = key
  if (s.activeProjectId) void useAnnotations.getState().load(s.activeProjectId)
})
