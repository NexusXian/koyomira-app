import {
  ArrowRightToLine,
  BookUp,
  Feather,
  ListPlus,
  PanelRightClose,
  Replace,
  Sparkles,
  SquarePen,
  X
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ID } from '../../../../shared/types'
import { useLayout } from '../../stores/layout'
import { useNav } from '../../stores/nav'
import { useSettings, useT } from '../../stores/settings'
import { useTerms } from '../../stores/terms'
import { useWorkspace } from '../../stores/workspace'
import { LINE_DRAG_TYPE, LINE_TEXT_DRAG_TYPE } from '../../utils/lines'
import {
  appendToOutline,
  assistantScope,
  ATTACH_LINE_PROMPTS,
  ATTACH_PROMPTS,
  linesTarget,
  pageContext,
  QUICK_PROMPTS,
  SCOPE_PROMPT,
  setTermDescription,
  textTarget,
  type AskTarget,
  useAssistant,
  WELCOME_KEYS
} from '../assistant'
import {
  resolveContextRefs,
  useAIContextGroups,
  useAIContextLineRefs,
  useAIProjectData
} from '../data'
import { formatSceneText, formatTime } from '../format'
import { AI_TYPE_ICONS } from '../meta'
import { useAI } from '../store'
import type { AIApplyAction, AIMessage } from '../types'
import { AICharacterDetail } from './AICharacterDetail'
import { AIChatInput } from './AIChatInput'
import { AIChatMessage } from './AIChatMessage'
import { AIContextPanel } from './AIContextPanel'
import { AIGenerationPreview } from './AIGenerationPreview'

/** Moves keyboard focus into the chat input. */
const focusInput = (): void => useAssistant.setState((s) => ({ focusKey: s.focusKey + 1 }))

/** The narrow input keeps the placeholder on one line. */
const shortName = (name: string): string => (name.length > 16 ? `${name.slice(0, 16)}…` : name)

/** The range a line's text drag carries; null for data the editor did not produce. */
function textDrag(text: string): { lineId: ID; start: number; end: number } | null {
  try {
    const value = JSON.parse(text) as Partial<{ lineId: ID; start: number; end: number }>
    return typeof value.lineId === 'string' &&
      typeof value.start === 'number' &&
      typeof value.end === 'number'
      ? { lineId: value.lineId, start: value.start, end: value.end }
      : null
  } catch {
    return null
  }
}

type DragKind = 'lines' | 'text'

/** The chat column beside the editor; it reads the page the writer is on and can write back to it. */
export function AIAssistantPanel({ width }: { width: number }): React.JSX.Element {
  const t = useT()
  const language = useSettings((s) => s.settings.language)
  const page = useNav((s) => s.page)
  const projectId = useWorkspace((s) => s.activeProjectId)
  const termId = useTerms((s) => s.focusId)
  const data = useAIProjectData()
  const groups = useAIContextGroups(data)
  const lineRefs = useAIContextLineRefs(data)
  const scope = assistantScope(page)
  const conversations = useAI((s) => s.conversations)
  const allMessages = useAI((s) => s.messages)
  const aiProjectId = useAI((s) => s.projectId)
  const activeConversationId = useAI((s) => s.activeConversationId)
  const draftInput = useAI((s) => s.draftInput)
  const sending = useAI((s) => s.sending)
  const error = useAI((s) => s.error)
  const attachment = useAssistant((s) => s.attachment)
  const focusKey = useAssistant((s) => s.focusKey)
  const setProject = useAI((s) => s.setProject)
  const setDraftInput = useAI((s) => s.setDraftInput)
  const sendMessage = useAI((s) => s.sendMessage)
  const stopMessage = useAI((s) => s.stopMessage)
  const regenerateMessage = useAI((s) => s.regenerateMessage)
  const saveDraft = useAI((s) => s.saveDraft)
  const deleteMessage = useAI((s) => s.deleteMessage)
  const newConversation = useAI((s) => s.newConversation)
  const openConversation = useAI((s) => s.openConversation)
  const removeContext = useAI((s) => s.removeContext)
  const clearError = useAI((s) => s.clearError)
  const setAssistantOpen = useLayout((s) => s.setAssistantOpen)
  const [picker, setPicker] = useState(false)
  /** The attachment whose full text is open; a new attachment closes the preview. */
  const [quoted, setQuoted] = useState<AskTarget | null>(null)
  /** A line, or text selected in a line, is being dragged over the column. */
  const [dragOver, setDragOver] = useState<DragKind | null>(null)
  const [characterId, setCharacterId] = useState<ID | null>(null)
  /** A reply shown in the generation preview, which confirms the write-back into the scene. */
  const [preview, setPreview] = useState<{
    content: string
    original: string
    replaceLineIds: ID[]
    characterId: ID | null
  } | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!projectId) return
    setProject(projectId, data)
  }, [projectId]) // eslint-disable-line react-hooks/exhaustive-deps

  const conversation = conversations.find((item) => item.id === activeConversationId) ?? null
  const messages = useMemo(
    () =>
      conversation
        ? allMessages.filter((message) => message.conversationId === conversation.id)
        : [],
    [allMessages, conversation]
  )
  const selectedIds = conversation?.contextIds
  const manualRefs = useMemo(
    () => resolveContextRefs(selectedIds ?? [], groups, lineRefs),
    [selectedIds, groups, lineRefs]
  )
  const pageRefs = useMemo(() => pageContext(scope, data, termId), [scope, data, termId])
  const refs = useMemo(() => {
    const seen = new Set<string>()
    return [...pageRefs, ...manualRefs].filter((ref) => {
      if (seen.has(ref.id)) return false
      seen.add(ref.id)
      return true
    })
  }, [pageRefs, manualRefs])
  const recent = useMemo(
    () =>
      conversations
        .filter(
          (item) =>
            item.projectId === aiProjectId &&
            item.id !== conversation?.id &&
            allMessages.some((message) => message.conversationId === item.id)
        )
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 4),
    [conversations, aiProjectId, conversation?.id, allMessages]
  )
  const showWelcome = !conversation || messages.length === 0
  const prompts = attachment
    ? attachment.lines
      ? ATTACH_LINE_PROMPTS
      : ATTACH_PROMPTS
    : QUICK_PROMPTS[scope]
  const welcome = WELCOME_KEYS[scope]
  const pageChips = pageRefs.filter((ref) => ref.type !== 'project')
  const reading = pageChips.length > 0 ? pageChips : pageRefs
  const project = data.project
  const term = scope === 'terms' ? (data.terms.find((item) => item.id === termId) ?? null) : null
  const activeScene = data.scenes.find((scene) => scene.id === data.activeSceneId) ?? null
  const stageLabel = t('line.stage')
  const narrationLabel = t('speaker.narration')
  /** The open scene as text; a reply can be compared with it even when nothing was quoted. */
  const sceneScript = useMemo(
    () =>
      activeScene
        ? formatSceneText(data.activeLines, data.characters, {
            stage: stageLabel,
            narration: narrationLabel
          })
        : '',
    [activeScene, data.activeLines, data.characters, stageLabel, narrationLabel]
  )

  const conversationId = conversation?.id ?? null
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
    const question = draftInput.trim()
    if (!question || sending) return
    void sendMessage(attachment ? `${question}\n\n${attachment.text}` : question, data, refs, {
      system: SCOPE_PROMPT[scope],
      quotedLines: attachment?.lines
    })
    useAssistant.setState({ attachment: null })
  }

  // Lines can be dropped anywhere on the column: a whole line from its grip, or text selected in a line.
  const dragKind = (e: React.DragEvent<HTMLElement>): DragKind | null => {
    if (scope !== 'script') return null
    const types = e.dataTransfer.types
    return types.includes(LINE_DRAG_TYPE)
      ? 'lines'
      : types.includes(LINE_TEXT_DRAG_TYPE)
        ? 'text'
        : null
  }

  const onDragOver = (e: React.DragEvent<HTMLElement>): void => {
    const kind = dragKind(e)
    if (!kind) return
    e.preventDefault()
    setDragOver(kind)
  }

  const onDragLeave = (e: React.DragEvent<HTMLElement>): void => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver(null)
  }

  const onDrop = (e: React.DragEvent<HTMLElement>): void => {
    const kind = dragKind(e)
    setDragOver(null)
    const sceneId = data.activeSceneId
    if (!kind || !sceneId) return
    e.preventDefault()
    const labels = { stage: t('line.stage'), narration: t('speaker.narration') }
    // A second dropped line joins the first, so several lines can be gathered one by one.
    const current = attachment?.lines
    const selection = kind === 'text' ? textDrag(e.dataTransfer.getData(LINE_TEXT_DRAG_TYPE)) : null
    const target =
      kind === 'lines'
        ? linesTarget(
            [
              ...(current && current.chapterId === sceneId ? current.lineIds : []),
              e.dataTransfer.getData(LINE_DRAG_TYPE)
            ],
            sceneId,
            data.activeLines,
            data.characters,
            labels
          )
        : selection && textTarget(selection, sceneId, data.activeLines, data.characters, labels)
    if (!target) return
    useAssistant.setState({ attachment: target, focusKey: useAssistant.getState().focusKey + 1 })
  }

  /** Where a reply can go on this page; none when there is nothing to write to. */
  const actionsFor = (message: AIMessage): AIApplyAction[] | undefined => {
    const content = message.content
    if (scope === 'script') {
      // The generation preview parses the reply into lines, confirms the change and reports it.
      const open = (replace: ID[], original: string, characterId: ID | null): boolean => {
        setPreview({ content, original, replaceLineIds: replace, characterId })
        return false
      }
      const actions: AIApplyAction[] = []
      const quoted = message.quotedLines
      const replaceable =
        quoted?.chapterId === data.activeSceneId
          ? quoted.lineIds.filter((id) => data.activeLines.some((line) => line.id === id))
          : []
      const targets = data.activeLines.filter((line) => replaceable.includes(line.id))
      const attachedCharacter = refs.find((ref) => ref.type === 'character')?.targetId ?? null
      // A reply line without a speaker name belongs to the one character whose lines were quoted.
      const speakers = new Set(
        targets.flatMap((line) =>
          line.type === 'dialogue' && line.characterId ? [line.characterId] : []
        )
      )
      if (replaceable.length > 0) {
        actions.push({
          title: t('ai.preview.replace'),
          icon: Replace,
          run: () =>
            open(
              replaceable,
              formatSceneText(targets, data.characters, {
                stage: t('line.stage'),
                narration: t('speaker.narration')
              }),
              speakers.size === 1 ? [...speakers][0] : attachedCharacter
            )
        })
      }
      if (activeScene) {
        actions.push({
          title: t('ai.preview.insert'),
          icon: ArrowRightToLine,
          run: () => open([], sceneScript, attachedCharacter)
        })
      }
      return actions.length > 0 ? actions : undefined
    }
    if (scope === 'outline' && project) {
      const outlineProjectId = project.id
      return [
        {
          title: t('ai.assistant.appendOutline'),
          done: t('ai.assistant.appendOutlineDone'),
          icon: ListPlus,
          run: async (): Promise<boolean> => {
            if (!window.confirm(t('ai.assistant.appendOutlineConfirm'))) return false
            if (await appendToOutline(outlineProjectId, content)) return true
            useAI.setState({ error: t('ai.assistant.writeFailed') })
            return false
          }
        }
      ]
    }
    if (term) {
      return [
        {
          title: t('ai.assistant.setTerm'),
          done: t('ai.assistant.setTermDone'),
          icon: BookUp,
          run: async (): Promise<boolean> => {
            if (
              term.description.trim() &&
              !window.confirm(t('ai.assistant.setTermConfirm', { name: term.name }))
            ) {
              return false
            }
            return setTermDescription(term, content)
          }
        }
      ]
    }
    return undefined
  }

  const character = characterId
    ? (data.characters.find((item) => item.id === characterId) ?? null)
    : null
  const hide = t('ai.assistant.hide')

  return (
    <aside
      className={`ai-assistant glass ${dragOver ? 'drop-target' : ''}`}
      style={{ width }}
      aria-label={t('ai.assistant.title')}
      data-tour="assistant-panel"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <div className="drag-region" />
      {dragOver && (
        <div className="ai-assistant-drop">
          <Sparkles />
          {t(dragOver === 'lines' ? 'ai.assistant.dropLines' : 'ai.assistant.dropText')}
        </div>
      )}
      {picker ? (
        <div className="ai-assistant-picker">
          <AIContextPanel
            groups={groups}
            lineRefs={lineRefs}
            characters={data.characters}
            onOpenCharacter={(id) => setCharacterId(id)}
            onClose={() => setPicker(false)}
          />
        </div>
      ) : (
        <>
          <header className="ai-assistant-head">
            <span className="ai-assistant-brand">
              <Feather />
              {t('ai.assistant.title')}
            </span>
            <span className="toolbar-spacer" />
            <button
              type="button"
              className="icon-btn"
              title={t('ai.chat.new')}
              aria-label={t('ai.chat.new')}
              onClick={() => {
                newConversation()
                focusInput()
              }}
            >
              <SquarePen />
            </button>
            <button
              type="button"
              className="icon-btn"
              title={hide}
              aria-label={hide}
              onClick={() => setAssistantOpen(false)}
            >
              <PanelRightClose />
            </button>
          </header>
          {reading.length > 0 && (
            <div className="ai-assistant-reading" data-tour="assistant-reading">
              <span>{t('ai.assistant.reading')}</span>
              {reading.map((ref) => (
                <span key={ref.id} className="ai-assistant-pill" title={ref.title}>
                  {ref.title}
                </span>
              ))}
              {scope === 'script' && (
                <span className="ai-assistant-drop-hint">{t('ai.assistant.dropHint')}</span>
              )}
            </div>
          )}
          <div className="ai-chat-scroll" ref={scrollRef}>
            <div className="ai-assistant-inner">
              {showWelcome || !conversation ? (
                <div className="ai-assistant-welcome">
                  <span className="ai-assistant-mark" aria-hidden>
                    <Feather />
                  </span>
                  <h3>{t(welcome.title)}</h3>
                  <p>{t(welcome.body)}</p>
                  {recent.length > 0 && (
                    <>
                      <h4>{t('ai.chat.recent')}</h4>
                      <div className="ai-assistant-recent">
                        {recent.map((item) => {
                          const Icon = AI_TYPE_ICONS[item.type]
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => openConversation(item.id)}
                            >
                              <Icon />
                              <span>{item.title}</span>
                            </button>
                          )
                        })}
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="ai-message-list">
                  {messages.map((message) => (
                    <AIChatMessage
                      key={message.id}
                      message={message}
                      sending={sending}
                      actions={
                        message.role === 'assistant' && message.status === 'complete'
                          ? actionsFor(message)
                          : undefined
                      }
                      onRegenerate={
                        message.role === 'assistant'
                          ? () =>
                              void regenerateMessage(message.id, data, refs, SCOPE_PROMPT[scope])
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
                      onContinue={message.role === 'assistant' ? () => focusInput() : undefined}
                      onDelete={() => deleteMessage(message.id)}
                    />
                  ))}
                </div>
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
          {(attachment || showWelcome) && prompts.length > 0 && (
            <div className="ai-assistant-suggest">
              {attachment && (
                <div className="ai-assistant-attachment">
                  <Sparkles />
                  <button
                    type="button"
                    className="ai-assistant-pill"
                    title={attachment.text}
                    aria-label={t('ai.assistant.viewQuote')}
                    onClick={() => setQuoted(attachment)}
                  >
                    {attachment.label}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title={t('ai.assistant.removeAttachment', { name: attachment.label })}
                    aria-label={t('ai.assistant.removeAttachment', { name: attachment.label })}
                    onClick={() => useAssistant.setState({ attachment: null })}
                  >
                    <X />
                  </button>
                </div>
              )}
              <div className="ai-assistant-chips">
                {prompts.map((prompt) => (
                  <button
                    key={prompt.promptKey}
                    type="button"
                    className="ai-assistant-pill"
                    onClick={() => {
                      setDraftInput(t(prompt.promptKey))
                      focusInput()
                    }}
                  >
                    {t(prompt.labelKey)}
                  </button>
                ))}
              </div>
            </div>
          )}
          <AIChatInput
            key={focusKey}
            value={draftInput}
            onChange={setDraftInput}
            onSend={send}
            onStop={() => stopMessage()}
            sending={sending}
            placeholder={
              attachment
                ? t('ai.assistant.askPlaceholder', { name: shortName(attachment.label) })
                : t('ai.assistant.placeholder')
            }
            contextRefs={manualRefs}
            onRemoveContext={(id) => removeContext(id)}
            onOpenContext={() => setPicker(true)}
            dataTour="assistant-input"
          />
        </>
      )}
      {character && (
        <AICharacterDetail character={character} onClose={() => setCharacterId(null)} />
      )}
      {preview && (
        <AIGenerationPreview
          title={conversation?.title ?? t('ai.assistant.title')}
          original={preview.original}
          results={[{ id: 'reply', content: preview.content }]}
          sceneTitle={activeScene?.title ?? null}
          characters={data.characters}
          characterId={preview.characterId}
          replaceLineIds={preview.replaceLineIds}
          onClose={() => setPreview(null)}
        />
      )}
      {quoted && quoted === attachment && (
        <QuotePreview text={quoted.text} onClose={() => setQuoted(null)} />
      )}
    </aside>
  )
}

/** The quoted text as it will be sent with the next message. */
function QuotePreview({ text, onClose }: { text: string; onClose(): void }): React.JSX.Element {
  const t = useT()
  return createPortal(
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal ai-quote-modal"
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t('ai.assistant.quoteTitle')}
      >
        <header className="ai-preview-head">
          <h3>{t('ai.assistant.quoteTitle')}</h3>
          <button
            type="button"
            className="icon-btn"
            title={t('common.close')}
            aria-label={t('common.close')}
            onClick={onClose}
          >
            <X />
          </button>
        </header>
        <div className="ai-quote-body">{text}</div>
        <div className="row-actions modal-actions">
          <button type="button" className="primary" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
