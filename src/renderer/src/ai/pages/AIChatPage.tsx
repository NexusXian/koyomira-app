import { X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useCloud } from '../../stores/cloud'
import { useSettings, useT } from '../../stores/settings'
import { AIChatInput } from '../components/AIChatInput'
import { AIChatMessage } from '../components/AIChatMessage'
import { AIWelcome } from '../components/AIWelcome'
import { formatTime } from '../format'
import { AI_TYPE_KEYS } from '../meta'
import { useAI } from '../store'
import type { AIContextGroup, AIContextReference, AIProjectData } from '../types'

export function AIChatPage({
  data,
  groups
}: {
  data: AIProjectData
  groups: readonly AIContextGroup[]
}): React.JSX.Element {
  const t = useT()
  const language = useSettings((s) => s.settings.language)
  const conversations = useAI((s) => s.conversations)
  const allMessages = useAI((s) => s.messages)
  const projectId = useAI((s) => s.projectId)
  const activeConversationId = useAI((s) => s.activeConversationId)
  const draftInput = useAI((s) => s.draftInput)
  const sending = useAI((s) => s.sending)
  const contextPanelOpen = useAI((s) => s.contextPanelOpen)
  const error = useAI((s) => s.error)
  const setDraftInput = useAI((s) => s.setDraftInput)
  const sendMessage = useAI((s) => s.sendMessage)
  const stopMessage = useAI((s) => s.stopMessage)
  const regenerateMessage = useAI((s) => s.regenerateMessage)
  const saveDraft = useAI((s) => s.saveDraft)
  const deleteMessage = useAI((s) => s.deleteMessage)
  const openConversation = useAI((s) => s.openConversation)
  const removeContext = useAI((s) => s.removeContext)
  const toggleContextPanel = useAI((s) => s.toggleContextPanel)
  const setView = useAI((s) => s.setView)
  const clearError = useAI((s) => s.clearError)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [focusKey, setFocusKey] = useState(0)

  const conversation = conversations.find((item) => item.id === activeConversationId) ?? null
  const messages = useMemo(
    () =>
      conversation
        ? allMessages.filter((message) => message.conversationId === conversation.id)
        : [],
    [allMessages, conversation]
  )
  const selectedIds = conversation?.contextIds
  const contextRefs = useMemo(() => {
    const byId = new Map(groups.flatMap((group) => group.items.map((item) => [item.id, item])))
    return (selectedIds ?? [])
      .map((id) => byId.get(id))
      .filter((item): item is AIContextReference => Boolean(item))
  }, [groups, selectedIds])
  const recent = useMemo(
    () =>
      conversations
        .filter(
          (item) =>
            item.projectId === projectId &&
            item.id !== conversation?.id &&
            allMessages.some((message) => message.conversationId === item.id)
        )
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 4),
    [conversations, projectId, conversation?.id, allMessages]
  )
  const showWelcome = !conversation || messages.length === 0
  const conversationId = conversation?.id ?? null

  useEffect(() => {
    void useCloud.getState().load()
    return window.api.cloud.onEvent((next) => useCloud.getState().setStatus(next))
  }, [])

  useEffect(() => {
    const element = scrollRef.current
    if (!element) return
    if (!conversationId || messages.length === 0) {
      element.scrollTop = 0
      return
    }
    element.scrollTop = element.scrollHeight
  }, [messages, sending, conversationId])

  const send = (): void => {
    if (!draftInput.trim() || sending) return
    void sendMessage(draftInput, data, contextRefs)
  }

  const quick = (prompt: string): void => {
    setDraftInput(prompt)
    setFocusKey((value) => value + 1)
  }

  const openContext = (): void => {
    if (!contextPanelOpen) toggleContextPanel()
  }

  return (
    <main className="ai-page ai-chat-page">
      <div className="ai-chat-scroll" ref={scrollRef}>
        <div className="ai-chat-inner">
          {showWelcome || !conversation ? (
            <AIWelcome
              data={data}
              recent={recent}
              onQuick={quick}
              onOpenConversation={openConversation}
              onViewHistory={() => setView('history')}
            />
          ) : (
            <>
              <header className="ai-chat-conversation-head">
                <div>
                  <span className={`badge ai-type-badge ${conversation.type}`}>
                    {t(AI_TYPE_KEYS[conversation.type])}
                  </span>
                  <h2>{conversation.title}</h2>
                </div>
                <span className="muted-inline">{formatTime(conversation.updatedAt, language)}</span>
              </header>
              <div className="ai-message-list">
                {messages.map((message) => (
                  <AIChatMessage
                    key={message.id}
                    message={message}
                    sending={sending}
                    onRegenerate={
                      message.role === 'assistant'
                        ? () => void regenerateMessage(message.id, data, contextRefs)
                        : undefined
                    }
                    onSaveDraft={
                      message.role === 'assistant'
                        ? () =>
                            saveDraft(
                              t('ai.chat.draftTitle', {
                                time: formatTime(message.createdAt, language)
                              }),
                              message.content,
                              conversation.title
                            )
                        : undefined
                    }
                    onContinue={
                      message.role === 'assistant'
                        ? () => setFocusKey((value) => value + 1)
                        : undefined
                    }
                    onDelete={() => deleteMessage(message.id)}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
      {error && (
        <div className="ai-inline-error" role="alert">
          {error}
          <button type="button" onClick={clearError}>
            <X />
            {t('common.close')}
          </button>
        </div>
      )}
      <AIChatInput
        key={focusKey}
        value={draftInput}
        onChange={setDraftInput}
        onSend={send}
        onStop={() => stopMessage()}
        sending={sending}
        placeholder={t(showWelcome ? 'ai.chat.welcomePlaceholder' : 'ai.chat.inputPlaceholder')}
        contextRefs={contextRefs}
        onRemoveContext={(id) => removeContext(id)}
        onOpenContext={openContext}
      />
    </main>
  )
}
