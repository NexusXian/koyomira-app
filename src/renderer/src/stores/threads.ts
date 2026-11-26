import { create } from 'zustand'
import type { ID, PlotThread, PlotThreadInput } from '../../../shared/types'
import { reportError } from './terms'
import { useWorkspace } from './workspace'

interface ThreadsState {
  threads: PlotThread[]
  /** Project the list belongs to; null until a project is opened. */
  projectId: ID | null
  load(projectId: ID): Promise<void>
  create(input: PlotThreadInput): Promise<boolean>
  update(id: ID, input: PlotThreadInput): Promise<boolean>
  remove(id: ID): Promise<void>
  /** Marks a scene as related to the thread from the scene's own editor. */
  linkScene(threadId: ID, chapterId: ID): Promise<void>
  unlinkScene(linkId: ID): Promise<void>
}

export const useThreads = create<ThreadsState>((set, get) => {
  const guarded = async (fn: () => Promise<unknown>): Promise<boolean> => {
    try {
      await fn()
      return true
    } catch (err) {
      reportError(err)
      return false
    }
  }
  const replace = (thread: PlotThread): void =>
    set((s) => ({ threads: s.threads.map((x) => (x.id === thread.id ? thread : x)) }))
  return {
    threads: [],
    projectId: null,

    load: async (projectId) => {
      try {
        const threads = await window.api.threads.list(projectId)
        if (useWorkspace.getState().activeProjectId === projectId) {
          set({ threads, projectId })
        }
      } catch (err) {
        reportError(err)
      }
    },

    create: (input) =>
      guarded(async () => {
        const projectId = get().projectId
        if (!projectId) throw new Error('No project is open')
        const thread = await window.api.threads.create(projectId, input)
        set((s) => ({ threads: [...s.threads, thread] }))
      }),

    update: (id, input) =>
      guarded(async () => {
        replace(await window.api.threads.update(id, input))
      }),

    remove: (id) =>
      guarded(async () => {
        await window.api.threads.remove(id)
        set((s) => ({ threads: s.threads.filter((x) => x.id !== id) }))
      }).then(() => {}),

    linkScene: async (threadId, chapterId) => {
      try {
        await window.api.threads.linkScene(threadId, chapterId)
        // The link changes the thread's own list of scenes, so the threads are read again.
        const projectId = useWorkspace.getState().activeProjectId
        if (projectId) await get().load(projectId)
      } catch (err) {
        reportError(err)
      }
    },

    unlinkScene: async (linkId) => {
      try {
        await window.api.threads.unlinkScene(linkId)
        set((s) => ({
          threads: s.threads.map((x) => ({ ...x, links: x.links.filter((l) => l.id !== linkId) }))
        }))
      } catch (err) {
        reportError(err)
      }
    }
  }
})
