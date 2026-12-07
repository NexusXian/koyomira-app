import { ArrowUp, Paperclip, Square, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { AI_REASONING_EFFORTS, type AIReasoningEffort } from '../../../../shared/ai'
import { useSettings, useT } from '../../stores/settings'
import type { AIContextReference } from '../types'

const VISIBLE_TAGS = 6

export function AIChatInput({
  value,
  onChange,
  onSend,
  onStop,
  sending,
  placeholder,
  contextRefs,
  onRemoveContext,
  onOpenContext,
  dataTour
}: {
  value: string
  onChange(value: string): void
  onSend(): void
  onStop(): void
  sending: boolean
  placeholder: string
  contextRefs: readonly AIContextReference[]
  onRemoveContext(id: string): void
  onOpenContext(): void
  dataTour?: string
}): React.JSX.Element {
  const t = useT()
  const reasoning = useSettings((s) => s.settings.ai.reasoningEffort)
  const ref = useRef<HTMLTextAreaElement>(null)
  const canSend = value.trim().length > 0 && !sending
  const hidden = Math.max(0, contextRefs.length - VISIBLE_TAGS)

  const setReasoning = (effort: AIReasoningEffort): void => {
    const settings = useSettings.getState().settings
    void useSettings.getState().update({ ai: { ...settings.ai, reasoningEffort: effort } })
  }

  useEffect(() => {
    ref.current?.focus()
  }, [])

  const keyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    if (canSend) onSend()
  }

  return (
    <div className="ai-chat-input" data-tour={dataTour}>
      <div className="ai-input-box">
        {contextRefs.length > 0 && (
          <div className="ai-input-tags">
            {contextRefs.slice(0, VISIBLE_TAGS).map((context) => (
              <button
                key={context.id}
                type="button"
                className="ai-context-tag"
                title={t('ai.chat.removeContext', { name: context.title })}
                onClick={() => onRemoveContext(context.id)}
              >
                {context.title}
                <X />
              </button>
            ))}
            {hidden > 0 && (
              <span
                className="ai-context-tag more"
                title={contextRefs
                  .slice(VISIBLE_TAGS)
                  .map((context) => context.title)
                  .join(', ')}
              >
                +{hidden}
              </span>
            )}
          </div>
        )}
        <div className="ai-input-row">
          <textarea
            ref={ref}
            value={value}
            placeholder={placeholder}
            aria-label={placeholder}
            rows={2}
            spellCheck={false}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={keyDown}
          />
          <div className="ai-input-actions">
            <button
              type="button"
              className="icon-btn"
              title={t('ai.chat.attachContext')}
              aria-label={t('ai.chat.attachContext')}
              onClick={onOpenContext}
            >
              <Paperclip />
            </button>
            {value && (
              <button
                type="button"
                className="icon-btn"
                title={t('ai.chat.clearInput')}
                aria-label={t('ai.chat.clearInput')}
                onClick={() => onChange('')}
              >
                <X />
              </button>
            )}
            <button
              type="button"
              className="ai-send"
              title={t(sending ? 'ai.chat.stop' : 'ai.chat.send')}
              aria-label={t(sending ? 'ai.chat.stop' : 'ai.chat.send')}
              disabled={!sending && !canSend}
              onClick={sending ? onStop : onSend}
            >
              {sending ? <Square /> : <ArrowUp />}
            </button>
          </div>
        </div>
        <div className="ai-input-hint">
          <span>{sending ? t('ai.chat.thinking') : t('ai.chat.hint')}</span>
          <span className="ai-input-meta">
            <label className="ai-reasoning" title={t('ai.settings.reasoningHint')}>
              <span>{t('ai.chat.reasoning')}</span>
              <select
                value={reasoning}
                aria-label={t('ai.settings.reasoning')}
                onChange={(event) => setReasoning(event.target.value as AIReasoningEffort)}
              >
                {AI_REASONING_EFFORTS.map((effort) => (
                  <option key={effort} value={effort}>
                    {t(`ai.settings.reasoning.${effort}`)}
                  </option>
                ))}
              </select>
            </label>
            <span className="ai-input-context-count">
              {t('ai.chat.contextCount', { n: contextRefs.length })}
            </span>
          </span>
        </div>
      </div>
    </div>
  )
}
