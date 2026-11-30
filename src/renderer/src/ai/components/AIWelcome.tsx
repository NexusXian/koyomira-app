import { ArrowRight, BookOpen, Feather } from 'lucide-react'
import { useSettings, useT } from '../../stores/settings'
import { formatTime } from '../format'
import { AI_QUICK_STARTS, AI_TYPE_ICONS, AI_TYPE_KEYS } from '../meta'
import type { AIConversation, AIProjectData } from '../types'

export function AIWelcome({
  data,
  recent,
  onQuick,
  onOpenConversation,
  onViewHistory
}: {
  data: AIProjectData
  recent: readonly AIConversation[]
  onQuick(prompt: string): void
  onOpenConversation(id: string): void
  onViewHistory(): void
}): React.JSX.Element {
  const t = useT()
  const language = useSettings((s) => s.settings.language)

  return (
    <div className="ai-welcome">
      <section className="ai-welcome-hero">
        <span className="ai-welcome-mark" aria-hidden>
          <Feather />
        </span>
        <div className="ai-welcome-copy">
          <span className="ai-welcome-eyebrow">{t('ai.title')}</span>
          <h2>{t('ai.chat.welcomeTitle')}</h2>
          <p>{t('ai.chat.welcomeIntro')}</p>
          {data.project && (
            <div className="ai-project-chip">
              <BookOpen />
              <span>{t('ai.chat.currentProject')}</span>
              <strong>{data.project.title}</strong>
            </div>
          )}
        </div>
      </section>

      <section className="ai-welcome-section">
        <h3>{t('ai.chat.quick')}</h3>
        <div className="ai-quick-grid">
          {AI_QUICK_STARTS.map((quick) => {
            const Icon = quick.icon
            return (
              <button
                key={quick.id}
                type="button"
                className="ai-quick"
                onClick={() => onQuick(t(quick.promptKey))}
              >
                <Icon />
                <span>{t(quick.labelKey)}</span>
              </button>
            )
          })}
        </div>
      </section>

      <section className="ai-welcome-section">
        <div className="ai-welcome-section-head">
          <h3>{t('ai.chat.recent')}</h3>
          <button type="button" className="ghost" onClick={onViewHistory}>
            {t('ai.chat.viewAll')}
            <ArrowRight />
          </button>
        </div>
        {recent.length === 0 ? (
          <p className="muted">{t('ai.chat.noRecent')}</p>
        ) : (
          <div className="ai-recent-list">
            {recent.map((conversation) => {
              const Icon = AI_TYPE_ICONS[conversation.type]
              return (
                <button
                  key={conversation.id}
                  type="button"
                  className="ai-recent"
                  onClick={() => onOpenConversation(conversation.id)}
                >
                  <span className="ai-recent-icon">
                    <Icon />
                  </span>
                  <span className="ai-recent-title">{conversation.title}</span>
                  <span className="ai-recent-meta">
                    {t(AI_TYPE_KEYS[conversation.type])} ·{' '}
                    {formatTime(conversation.updatedAt, language)}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
