import { create } from 'zustand'
import type { ID, ScriptLine } from '../../../shared/types'
import type { AIAnalysisFinding, AIFeatureKey } from '../../../shared/ai'
import { t, useSettings } from '../stores/settings'
import { useOutline } from '../stores/outline'
import { useWorkspace } from '../stores/workspace'
import { analysisSummary, seedConversations } from './mock'
import { shortTitle } from './format'
import {
  contextId,
  type AIAnalysisResult,
  type AIAnalysisTaskId,
  type AIConversation,
  type AIConversationType,
  type AIContextReference,
  type AIDraft,
  type AIMessage,
  type AIProjectData,
  type AISavedContext,
  type AIToolId,
  type AIView,
  type QuotedLines
} from './types'

const STORAGE_KEY = 'koyomira.ai'

export type AIStatus = 'idle' | 'running' | 'done' | 'error'

interface AIState {
  projectId: ID | null
  view: AIView
  conversations: AIConversation[]
  messages: AIMessage[]
  drafts: AIDraft[]
  savedContexts: AISavedContext[]
  seededProjectIds: ID[]
  activeConversationId: ID | null
  draftInput: string
  contextPanelOpen: boolean
  currentToolId: AIToolId | null
  analysisTask: AIAnalysisTaskId | null
  analysisResults: AIAnalysisResult[]
  analysisStatus: AIStatus
  analysisError: string | null
  roleIds: ID[]
  sending: boolean
  requestId: string | null
  error: string | null

  setProject(projectId: ID | null, data: AIProjectData): void
  setView(view: AIView): void
  openConversation(id: ID): void
  newConversation(): void
  setDraftInput(text: string): void
  sendMessage(
    prompt: string,
    data: AIProjectData,
    refs: readonly AIContextReference[],
    options?: { system?: string; quotedLines?: QuotedLines }
  ): Promise<void>
  regenerateMessage(
    messageId: ID,
    data: AIProjectData,
    refs: readonly AIContextReference[],
    system?: string
  ): Promise<void>
  stopMessage(): void
  deleteMessage(id: ID): void
  renameConversation(id: ID, title: string): void
  removeConversation(id: ID): void
  toggleContext(ref: AIContextReference): void
  removeContext(id: string): void
  setContextIds(ids: string[]): void
  clearContext(): void
  pruneContexts(live: ReadonlySet<string>, lineIds: ReadonlySet<string>): void
  toggleContextPanel(): void
  setTool(id: AIToolId | null): void
  runAnalysis(task: AIAnalysisTaskId, data: AIProjectData, lines: ScriptLine[]): void
  clearAnalysis(): void
  setRoleIds(ids: ID[]): void
  toggleRole(id: ID): void
  clearRoles(): void
  saveDraft(title: string, content: string, source: string): void
  removeDraft(id: ID): void
  saveContext(name: string): void
  applyContext(id: ID): void
  removeSavedContext(id: ID): void
  clearError(): void
}

interface PersistedState {
  conversations: AIConversation[]
  messages: AIMessage[]
  drafts: AIDraft[]
  savedContexts: AISavedContext[]
  seededProjectIds: ID[]
}

function loadPersisted(): Partial<PersistedState> {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<
      Record<keyof PersistedState, unknown>
    >
    const array = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : [])
    const messages = array<AIMessage>(raw.messages)
      .filter((message) => message.status !== 'streaming' || Boolean(message.content))
      .map((message) =>
        message.status === 'streaming' ? { ...message, status: 'error' as const } : message
      )
    return {
      conversations: array<AIConversation>(raw.conversations),
      messages,
      drafts: array<AIDraft>(raw.drafts),
      savedContexts: array<AISavedContext>(raw.savedContexts),
      seededProjectIds: array<ID>(raw.seededProjectIds)
    }
  } catch {
    return {}
  }
}

const initial = loadPersisted()

function analysisContextRefs(data: AIProjectData): AIContextReference[] {
  const refs: AIContextReference[] = []
  const add = (type: AIContextReference['type'], targetId: string, title: string): void => {
    refs.push({ id: contextId(type, targetId), type, targetId, title })
  }
  if (data.project) add('project', data.project.id, data.project.title)
  for (const character of data.characters) add('character', character.id, character.name)
  for (const chapter of data.chapters) {
    add(chapter.kind === 'scene' ? 'scene' : 'chapter', chapter.id, chapter.title)
  }
  if (data.outline) add('outline', data.outline.id, t('ai.context.outline'))
  for (const thread of data.threads) add('foreshadowing', thread.id, thread.title)
  for (const term of data.terms) add('glossary', term.id, term.name)
  for (const variable of data.variables) add('variable', variable.id, variable.name)
  return refs
}

function findingRef(
  ref: { type: AIContextReference['type']; targetId: string },
  data: AIProjectData
): AIContextReference | null {
  const type = ref.type
  let title: string | undefined
  if (type === 'project') title = data.project?.id === ref.targetId ? data.project.title : undefined
  else if (type === 'character') {
    title = data.characters.find((item) => item.id === ref.targetId)?.name
  } else if (type === 'chapter' || type === 'scene' || type === 'timeline') {
    title = data.chapters.find((item) => item.id === ref.targetId)?.title
  } else if (type === 'outline') {
    title = data.outline?.id === ref.targetId ? t('ai.context.outline') : undefined
  } else if (type === 'foreshadowing') {
    title = data.threads.find((item) => item.id === ref.targetId)?.title
  } else if (type === 'glossary') {
    title = data.terms.find((item) => item.id === ref.targetId)?.name
  } else if (type === 'variable') {
    title = data.variables.find((item) => item.id === ref.targetId)?.name
  }
  return title ? { id: contextId(type, ref.targetId), type, targetId: ref.targetId, title } : null
}

function analysisResultsFrom(
  findings: readonly AIAnalysisFinding[],
  task: AIAnalysisTaskId,
  data: AIProjectData
): AIAnalysisResult[] {
  const now = new Date().toISOString()
  return findings.map((finding) => ({
    id: crypto.randomUUID(),
    taskId: task,
    type: task,
    title: finding.title,
    description: finding.description,
    severity: finding.severity,
    references: finding.references
      .map((ref) => findingRef(ref, data))
      .filter((ref): ref is AIContextReference => Boolean(ref)),
    quote: finding.quote,
    suggestions: finding.suggestions,
    createdAt: now
  }))
}

/** A request failure as shown to the user. */
export function aiErrorText(error: { code: string; message: string }): string {
  if (error.code === 'AI_DISABLED') return t('ai.settings.aiDisabled')
  if (error.code === 'MODEL_NOT_FOUND' || error.code === 'PROVIDER_NOT_FOUND') {
    return t('ai.chat.notConfigured')
  }
  return error.message
}

export const useAI = create<AIState>((set, get) => {
  const activeConversation = (): AIConversation | null => {
    const { activeConversationId, conversations } = get()
    return conversations.find((conversation) => conversation.id === activeConversationId) ?? null
  }

  const ensureConversation = (type: AIConversationType = 'chat'): AIConversation => {
    const existing = activeConversation()
    if (existing) return existing
    const projectId = get().projectId
    const now = new Date().toISOString()
    const conversation: AIConversation = {
      id: crypto.randomUUID(),
      projectId: projectId ?? '',
      title: t('ai.chat.newTitle'),
      type,
      createdAt: now,
      updatedAt: now,
      contextIds: projectId ? [contextId('project', projectId)] : []
    }
    set((s) => ({
      conversations: [conversation, ...s.conversations],
      activeConversationId: conversation.id
    }))
    return conversation
  }

  const updateConversation = (id: ID, patch: Partial<AIConversation>): void => {
    set((s) => ({
      conversations: s.conversations.map((conversation) =>
        conversation.id === id ? { ...conversation, ...patch } : conversation
      )
    }))
  }

  const replaceMessage = (id: ID, patch: Partial<AIMessage>): void => {
    set((s) => ({
      messages: s.messages.map((message) =>
        message.id === id ? { ...message, ...patch } : message
      )
    }))
  }

  const featureFor = (type: AIConversationType): AIFeatureKey => {
    if (type === 'writing') return 'continue'
    if (type === 'analysis') return 'plot-analysis'
    if (type === 'role') return 'roleplay'
    return 'chat'
  }

  const startReply = async (
    replyId: ID,
    conversationId: ID,
    history: AIMessage[],
    refs: readonly AIContextReference[],
    feature: AIFeatureKey,
    system?: string
  ): Promise<void> => {
    if (!useSettings.getState().settings.ai.enabled) {
      replaceMessage(replyId, { content: t('ai.settings.aiDisabled'), status: 'error' })
      set({ sending: false, requestId: null })
      return
    }
    try {
      // The reference material is read from the database, so pending edits must land first.
      await Promise.all([useWorkspace.getState().flush(), useOutline.getState().flush()])
    } catch {
      // A failed save leaves the last saved scene in the context; the request can still run.
    }
    const requestId = crypto.randomUUID()
    set({ sending: true, requestId, error: null })
    let settled = false
    const unsubscribe = window.api.ai.chat.onEvent(({ requestId: incoming, event }) => {
      if (incoming !== requestId || settled) return
      if (event.type === 'text-delta') {
        set((s) => ({
          messages: s.messages.map((message) =>
            message.id === replyId ? { ...message, content: message.content + event.text } : message
          )
        }))
        return
      }
      if (event.type === 'finish') {
        settled = true
        replaceMessage(replyId, { status: 'complete' })
        updateConversation(conversationId, { updatedAt: new Date().toISOString() })
        set({ sending: false, requestId: null })
        unsubscribe()
        return
      }
      settled = true
      const aborted = event.error.code === 'REQUEST_ABORTED'
      const current = get().messages.find((message) => message.id === replyId)
      const content = current?.content || (aborted ? t('ai.chat.cancelled') : event.error.message)
      replaceMessage(replyId, { content, status: aborted ? 'complete' : 'error' })
      set({
        sending: false,
        requestId: null,
        error: aborted ? null : aiErrorText(event.error)
      })
      unsubscribe()
    })

    void window.api.ai.chat
      .start({
        requestId,
        messages: history.map((message) => ({ role: message.role, content: message.content })),
        context: refs.slice(0, 200).map((ref) => ({ type: ref.type, targetId: ref.targetId })),
        feature,
        system
      })
      .then((result) => {
        if (result.ok || settled) return
        settled = true
        const message = aiErrorText(result.error)
        replaceMessage(replyId, { content: message, status: 'error' })
        set({ sending: false, requestId: null, error: message })
        unsubscribe()
      })
      .catch((err: unknown) => {
        if (settled) return
        settled = true
        const message = err instanceof Error ? err.message : String(err)
        replaceMessage(replyId, { content: message, status: 'error' })
        set({ sending: false, requestId: null, error: message })
        unsubscribe()
      })
  }

  return {
    projectId: null,
    view: 'chat',
    conversations: initial.conversations ?? [],
    messages: initial.messages ?? [],
    drafts: initial.drafts ?? [],
    savedContexts: initial.savedContexts ?? [],
    seededProjectIds: initial.seededProjectIds ?? [],
    activeConversationId: null,
    draftInput: '',
    contextPanelOpen: window.innerWidth > 1500,
    currentToolId: null,
    analysisTask: null,
    analysisResults: [],
    analysisStatus: 'idle',
    analysisError: null,
    roleIds: [],
    sending: false,
    requestId: null,
    error: null,

    setProject: (projectId, data) => {
      if (get().projectId === projectId) return
      const seeded = projectId
        ? get().seededProjectIds.includes(projectId) ||
          get().conversations.some((conversation) => conversation.projectId === projectId)
        : true
      let seed = { conversations: [] as AIConversation[], messages: [] as AIMessage[] }
      if (projectId && !seeded) seed = seedConversations({ projectId, data })
      set((s) => ({
        projectId,
        view: 'chat',
        activeConversationId: null,
        draftInput: '',
        conversations: [...seed.conversations, ...s.conversations],
        messages: [...seed.messages, ...s.messages],
        seededProjectIds: projectId ? [...s.seededProjectIds, projectId] : s.seededProjectIds,
        analysisTask: null,
        analysisResults: [],
        analysisStatus: 'idle',
        analysisError: null,
        roleIds: [],
        currentToolId: null,
        sending: false,
        error: null
      }))
    },

    setView: (view) => {
      set({ view })
    },

    openConversation: (id) => {
      const conversation = get().conversations.find((item) => item.id === id)
      if (!conversation) return
      set({
        activeConversationId: id,
        view: 'chat',
        draftInput: '',
        error: null
      })
    },

    newConversation: () => {
      const current = activeConversation()
      if (current && !get().messages.some((message) => message.conversationId === current.id)) {
        set({ view: 'chat', draftInput: '' })
        return
      }
      const projectId = get().projectId
      const now = new Date().toISOString()
      const conversation: AIConversation = {
        id: crypto.randomUUID(),
        projectId: projectId ?? '',
        title: t('ai.chat.newTitle'),
        type: 'chat',
        createdAt: now,
        updatedAt: now,
        contextIds: projectId ? [contextId('project', projectId)] : []
      }
      set((s) => ({
        conversations: [conversation, ...s.conversations],
        activeConversationId: conversation.id,
        view: 'chat',
        draftInput: ''
      }))
    },

    setDraftInput: (text) => {
      set({ draftInput: text })
    },

    sendMessage: async (prompt, _data, refs, options) => {
      const clean = prompt.trim()
      if (!clean || get().sending) return
      const conversation = ensureConversation()
      const isFirst = !get().messages.some((message) => message.conversationId === conversation.id)
      const now = new Date().toISOString()
      const userMessage: AIMessage = {
        id: crypto.randomUUID(),
        conversationId: conversation.id,
        role: 'user',
        content: clean,
        createdAt: now,
        status: 'complete'
      }
      const replyMessage: AIMessage = {
        id: crypto.randomUUID(),
        conversationId: conversation.id,
        role: 'assistant',
        content: '',
        createdAt: now,
        status: 'streaming',
        ...(options?.quotedLines ? { quotedLines: options.quotedLines } : {})
      }
      set((s) => ({
        messages: [...s.messages, userMessage, replyMessage],
        conversations: s.conversations.map((item) =>
          item.id === conversation.id
            ? {
                ...item,
                title: isFirst ? shortTitle(clean) : item.title,
                updatedAt: now
              }
            : item
        ),
        draftInput: '',
        sending: true,
        error: null
      }))
      const history = get()
        .messages.filter(
          (message) =>
            message.conversationId === conversation.id &&
            message.id !== replyMessage.id &&
            message.status !== 'streaming' &&
            message.status !== 'error' &&
            message.content.trim()
        )
        .slice(-40)
      void startReply(
        replyMessage.id,
        conversation.id,
        history,
        refs,
        featureFor(conversation.type),
        options?.system
      )
    },

    regenerateMessage: async (messageId, _data, refs, system) => {
      if (get().sending) return
      const message = get().messages.find((item) => item.id === messageId)
      if (!message || message.role !== 'assistant') return
      const siblings = get().messages.filter(
        (item) => item.conversationId === message.conversationId
      )
      const index = siblings.findIndex((item) => item.id === messageId)
      const history = siblings
        .slice(0, index)
        .filter(
          (item) => item.status !== 'streaming' && item.status !== 'error' && item.content.trim()
        )
        .slice(-40)
      if (!history.some((item) => item.role === 'user')) return
      const conversation = get().conversations.find((item) => item.id === message.conversationId)
      if (!conversation) return
      replaceMessage(messageId, { content: '', status: 'streaming' })
      void startReply(
        messageId,
        conversation.id,
        history,
        refs,
        featureFor(conversation.type),
        system
      )
    },

    stopMessage: () => {
      const requestId = get().requestId
      if (requestId) void window.api.ai.chat.cancel(requestId)
    },

    deleteMessage: (id) => {
      set((s) => ({ messages: s.messages.filter((message) => message.id !== id) }))
    },

    renameConversation: (id, title) => {
      const clean = title.trim()
      if (!clean) return
      updateConversation(id, { title: clean })
    },

    removeConversation: (id) => {
      set((s) => ({
        conversations: s.conversations.filter((conversation) => conversation.id !== id),
        messages: s.messages.filter((message) => message.conversationId !== id),
        activeConversationId: s.activeConversationId === id ? null : s.activeConversationId
      }))
    },

    toggleContext: (ref) => {
      const conversation = ensureConversation()
      const ids = conversation.contextIds.includes(ref.id)
        ? conversation.contextIds.filter((id) => id !== ref.id)
        : [...conversation.contextIds, ref.id]
      updateConversation(conversation.id, { contextIds: ids })
    },

    removeContext: (id) => {
      const conversation = activeConversation()
      if (!conversation) return
      updateConversation(conversation.id, {
        contextIds: conversation.contextIds.filter((item) => item !== id)
      })
    },

    setContextIds: (ids) => {
      const conversation = ensureConversation()
      updateConversation(conversation.id, { contextIds: [...new Set(ids)] })
    },

    clearContext: () => {
      const conversation = activeConversation()
      if (!conversation) return
      updateConversation(conversation.id, { contextIds: [] })
    },

    pruneContexts: (live, lineIds) => {
      const projectId = get().projectId
      if (!projectId) return
      const kept = (id: string): boolean => live.has(id) || lineIds.has(id)
      let changed = false
      const conversations = get().conversations.map((conversation) => {
        if (conversation.projectId !== projectId) return conversation
        const contextIds = conversation.contextIds.filter(kept)
        if (contextIds.length === conversation.contextIds.length) return conversation
        changed = true
        return { ...conversation, contextIds }
      })
      const savedContexts = get().savedContexts.map((saved) => {
        if (saved.projectId !== projectId) return saved
        const contextIds = saved.contextIds.filter(kept)
        if (contextIds.length === saved.contextIds.length) return saved
        changed = true
        return { ...saved, contextIds }
      })
      if (!changed) return
      set({ conversations, savedContexts })
    },

    toggleContextPanel: () => {
      set((s) => ({ contextPanelOpen: !s.contextPanelOpen }))
    },

    setTool: (id) => {
      set({ currentToolId: id })
    },

    runAnalysis: (task, data) => {
      if (get().analysisStatus === 'running') return
      const projectId = get().projectId
      const contextIds = [...(activeConversation()?.contextIds ?? [])]
      set({
        analysisTask: task,
        analysisResults: [],
        analysisStatus: 'running',
        analysisError: null
      })
      const context = analysisContextRefs(data)
      void window.api.ai
        .analyze({
          taskId: task,
          context: context.slice(0, 200).map((ref) => ({ type: ref.type, targetId: ref.targetId })),
          feature: task === 'characterConsistency' ? 'character-analysis' : 'plot-analysis'
        })
        .then((result) => {
          if (get().projectId !== projectId) return
          if (!result.ok) {
            set({ analysisStatus: 'error', analysisError: result.error.message })
            return
          }
          const results = analysisResultsFrom(result.findings, task, data)
          set({ analysisResults: results, analysisStatus: 'done' })
          if (!projectId) return
          const name = t(`ai.analysis.${task}.name`)
          const now = new Date().toISOString()
          const conversation: AIConversation = {
            id: crypto.randomUUID(),
            projectId,
            title: name,
            type: 'analysis',
            createdAt: now,
            updatedAt: now,
            contextIds
          }
          const messages: AIMessage[] = [
            {
              id: crypto.randomUUID(),
              conversationId: conversation.id,
              role: 'user',
              content: t('ai.analysis.historyPrompt', { name }),
              createdAt: now,
              status: 'complete'
            },
            {
              id: crypto.randomUUID(),
              conversationId: conversation.id,
              role: 'assistant',
              content: t('ai.analysis.historyReply', {
                n: results.length,
                list: results.length ? analysisSummary(results) : t('ai.analysis.noResults')
              }),
              createdAt: now,
              status: 'complete'
            }
          ]
          set((s) => ({
            conversations: [conversation, ...s.conversations],
            messages: [...s.messages, ...messages]
          }))
        })
        .catch((err: unknown) => {
          if (get().projectId !== projectId) return
          set({
            analysisStatus: 'error',
            analysisError: err instanceof Error ? err.message : String(err)
          })
        })
    },

    clearAnalysis: () => {
      set({ analysisTask: null, analysisResults: [], analysisStatus: 'idle', analysisError: null })
    },

    setRoleIds: (ids) => {
      set({ roleIds: [...new Set(ids)] })
    },

    toggleRole: (id) => {
      set((s) => ({
        roleIds: s.roleIds.includes(id)
          ? s.roleIds.filter((item) => item !== id)
          : [...s.roleIds, id]
      }))
    },

    clearRoles: () => {
      set({ roleIds: [] })
    },

    saveDraft: (title, content, source) => {
      const projectId = get().projectId
      if (!projectId || !content.trim()) return
      const draft: AIDraft = {
        id: crypto.randomUUID(),
        projectId,
        title: title.trim() || t('ai.chat.addDraft'),
        content,
        source,
        createdAt: new Date().toISOString()
      }
      set((s) => ({ drafts: [draft, ...s.drafts].slice(0, 50) }))
    },

    removeDraft: (id) => {
      set((s) => ({ drafts: s.drafts.filter((draft) => draft.id !== id) }))
    },

    saveContext: (name) => {
      const projectId = get().projectId
      if (!projectId) return
      const conversation = ensureConversation()
      const clean = name.trim()
      if (!clean || conversation.contextIds.length === 0) return
      const saved: AISavedContext = {
        id: crypto.randomUUID(),
        projectId,
        name: clean,
        contextIds: [...conversation.contextIds],
        createdAt: new Date().toISOString()
      }
      set((s) => ({ savedContexts: [saved, ...s.savedContexts].slice(0, 30) }))
    },

    applyContext: (id) => {
      const saved = get().savedContexts.find((item) => item.id === id)
      if (!saved) return
      const conversation = ensureConversation()
      updateConversation(conversation.id, { contextIds: [...saved.contextIds] })
    },

    removeSavedContext: (id) => {
      set((s) => ({ savedContexts: s.savedContexts.filter((item) => item.id !== id) }))
    },

    clearError: () => set({ error: null })
  }
})

useAI.subscribe((s, previous) => {
  if (
    s.conversations === previous.conversations &&
    s.messages === previous.messages &&
    s.drafts === previous.drafts &&
    s.savedContexts === previous.savedContexts &&
    s.seededProjectIds === previous.seededProjectIds
  ) {
    return
  }
  const data: PersistedState = {
    conversations: s.conversations,
    messages: s.messages,
    drafts: s.drafts,
    savedContexts: s.savedContexts,
    seededProjectIds: s.seededProjectIds
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    // Best-effort persistence only.
  }
})
