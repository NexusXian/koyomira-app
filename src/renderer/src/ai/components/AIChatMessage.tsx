import { Check, Copy, Feather, MessageCircle, RefreshCw, Save, Trash2, User } from 'lucide-react'
import { useState } from 'react'
import { CloudAvatar } from '../../components/CloudAvatar'
import { cloudName, useCloud } from '../../stores/cloud'
import { useSettings, useT } from '../../stores/settings'
import { copyText } from '../clipboard'
import { formatTime } from '../format'
import type { AIApplyAction, AIMessage } from '../types'
import { AIMarkdown } from './AIMarkdown'

export function AIChatMessage({
  message,
  sending,
  onRegenerate,
  onSaveDraft,
  onContinue,
  onDelete,
  actions
}: {
  message: AIMessage
  sending: boolean
  onRegenerate?(): void
  onSaveDraft?(): void
  onContinue?(): void
  onDelete(): void
  /** Offer the reply to the document the writer has open, such as the outline or the scene. */
  actions?: readonly AIApplyAction[]
}): React.JSX.Element {
  const t = useT()
  const language = useSettings((s) => s.settings.language)
  const user = useCloud((s) => s.status.user)
  const [copied, setCopied] = useState(false)
  const [saved, setSaved] = useState(false)
  const assistant = message.role === 'assistant'
  const name =
    assistant || !user ? t(assistant ? 'ai.chat.assistant' : 'ai.chat.user') : cloudName(user)

  const copy = async (): Promise<void> => {
    if (!(await copyText(message.content))) return
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  const save = (): void => {
    onSaveDraft?.()
    setSaved(true)
    window.setTimeout(() => setSaved(false), 1500)
  }

  return (
    <article className={`ai-message ${message.role}`}>
      <span className={`ai-message-avatar ${assistant ? 'assistant' : 'user'}`} aria-hidden>
        {assistant ? (
          <Feather />
        ) : user ? (
          <CloudAvatar name={cloudName(user)} avatar={user.avatar} />
        ) : (
          <User />
        )}
      </span>
      <div className="ai-message-body">
        <div className="ai-message-meta">
          <span>{name}</span>
          <time dateTime={message.createdAt}>{formatTime(message.createdAt, language)}</time>
        </div>
        <div className={`ai-message-bubble ${message.status}`}>
          {message.status === 'streaming' ? (
            message.content ? (
              <AIMarkdown content={message.content} cursor />
            ) : (
              <span className="ai-typing" title={t('ai.chat.thinking')}>
                <span />
                <span />
                <span />
              </span>
            )
          ) : assistant ? (
            <AIMarkdown content={message.content} />
          ) : (
            message.content
          )}
        </div>
        {assistant && message.status === 'complete' && message.content && actions?.length && (
          <div className="ai-apply-row">
            {actions.map((action) => (
              <ApplyButton key={action.title} action={action} />
            ))}
          </div>
        )}
        <div className="ai-message-actions">
          {message.status !== 'streaming' && message.content && (
            <button
              type="button"
              className="icon-btn"
              title={t(copied ? 'ai.chat.copied' : 'ai.chat.copy')}
              aria-label={t('ai.chat.copy')}
              onClick={() => void copy()}
            >
              {copied ? <Check /> : <Copy />}
            </button>
          )}
          {assistant && onRegenerate && message.status !== 'streaming' && (
            <button
              type="button"
              className="icon-btn"
              title={t('ai.chat.regenerate')}
              aria-label={t('ai.chat.regenerate')}
              disabled={sending}
              onClick={onRegenerate}
            >
              <RefreshCw />
            </button>
          )}
          {assistant && onSaveDraft && message.content && message.status === 'complete' && (
            <button
              type="button"
              className="icon-btn"
              title={t(saved ? 'ai.chat.draftSaved' : 'ai.chat.addDraft')}
              aria-label={t('ai.chat.addDraft')}
              onClick={save}
            >
              {saved ? <Check /> : <Save />}
            </button>
          )}
          {assistant && onContinue && message.status !== 'streaming' && (
            <button
              type="button"
              className="icon-btn"
              title={t('ai.chat.continue')}
              aria-label={t('ai.chat.continue')}
              onClick={onContinue}
            >
              <MessageCircle />
            </button>
          )}
          <button
            type="button"
            className="icon-btn danger"
            title={t('ai.chat.deleteMessage')}
            aria-label={t('ai.chat.deleteMessage')}
            onClick={() => {
              if (window.confirm(t('ai.chat.deleteMessageConfirm'))) onDelete()
            }}
          >
            <Trash2 />
          </button>
        </div>
      </div>
    </article>
  )
}

function ApplyButton({ action }: { action: AIApplyAction }): React.JSX.Element {
  const [applied, setApplied] = useState(false)
  const run = (): void => {
    void Promise.resolve(action.run()).then((ok) => {
      if (!ok) return
      setApplied(true)
      window.setTimeout(() => setApplied(false), 1500)
    })
  }
  return (
    <button type="button" className="ghost ai-apply" onClick={run}>
      {applied ? <Check /> : <action.icon />}
      {applied ? (action.done ?? action.title) : action.title}
    </button>
  )
}
