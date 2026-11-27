import { create } from 'zustand'
import type { ID, Snippet, SnippetInput } from '../../../shared/types'
import { useCaret } from './caret'
import { reportError } from './terms'
import { useWorkspace } from './workspace'
import { copyLine } from '../utils/lines'

interface SnippetsState {
  snippets: Snippet[]
  load(projectId: ID): Promise<void>
  create(input: SnippetInput): Promise<boolean>
  update(id: ID, input: SnippetInput): Promise<boolean>
  remove(id: ID): Promise<void>
  importFromFile(): Promise<boolean>
  exportToFile(): Promise<void>
  /** Inserts a detached copy after the focused line, or at the end. */
  insert(snippet: Snippet): Promise<boolean>
}

export const useSnippets = create<SnippetsState>((set, get) => ({
  snippets: [],

  load: async (projectId) => {
    try {
      set({ snippets: await window.api.snippets.list(projectId) })
    } catch (err) {
      reportError(err)
    }
  },

  create: async (input) => {
    const projectId = useWorkspace.getState().activeProjectId
    if (!projectId) return false
    try {
      const snippet = await window.api.snippets.create(projectId, input)
      set((s) => ({ snippets: [...s.snippets, snippet] }))
      return true
    } catch (err) {
      reportError(err)
      return false
    }
  },

  update: async (id, input) => {
    try {
      const snippet = await window.api.snippets.update(id, input)
      set((s) => ({ snippets: s.snippets.map((x) => (x.id === id ? snippet : x)) }))
      return true
    } catch (err) {
      reportError(err)
      return false
    }
  },

  remove: async (id) => {
    try {
      await window.api.snippets.remove(id)
      set((s) => ({ snippets: s.snippets.filter((x) => x.id !== id) }))
    } catch (err) {
      reportError(err)
    }
  },

  importFromFile: async () => {
    const projectId = useWorkspace.getState().activeProjectId
    if (!projectId) return false
    try {
      const added = await window.api.snippets.importFromFile(projectId)
      if (!added) return false
      await get().load(projectId)
      return true
    } catch (err) {
      reportError(err)
      return false
    }
  },

  exportToFile: async () => {
    const projectId = useWorkspace.getState().activeProjectId
    if (!projectId) return
    try {
      await window.api.snippets.exportToFile(projectId)
    } catch (err) {
      reportError(err)
    }
  },

  insert: async (snippet) => {
    const ws = useWorkspace.getState()
    if (!ws.activeChapterId) return false
    const scope = {
      characterIds: new Set(ws.characters.map((c) => c.id)),
      sceneIds: new Set(ws.chapters.filter((c) => c.kind === 'scene').map((c) => c.id)),
      variableIds: new Set(ws.variables.map((v) => v.id))
    }
    const copies = snippet.lines.map((line) => copyLine(line, scope))
    if (!copies.length) return false
    const focused = useCaret.getState().activeLineId
    const at = focused ? ws.lines.findIndex((line) => line.id === focused) : -1
    const index = at >= 0 ? at + 1 : ws.lines.length
    ws.setLines([...ws.lines.slice(0, index), ...copies, ...ws.lines.slice(index)], {
      action: 'insert',
      lineId: copies[0].id
    })
    ws.requestFocusLine(copies[0].id)
    return await ws.flush()
  }
}))
