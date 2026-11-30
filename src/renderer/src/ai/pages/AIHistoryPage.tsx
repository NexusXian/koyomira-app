import { ArrowRight, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSettings, useT } from '../../stores/settings'
import { askText } from '../../stores/prompt'
import { useWorkspace } from '../../stores/workspace'
import { formatDate, formatTime } from '../format'
import { AI_TYPE_KEYS, AI_TYPE_ICONS } from '../meta'
import { useAI } from '../store'

export function AIHistoryPage(): React.JSX.Element {
  const t = useT()
  const language = useSettings((s) => s.settings.language)
  const projectId = useAI((s) => s.projectId)
  const conversations = useAI((s) => s.conversations)
  const drafts = useAI((s) => s.drafts)
  const openConversation = useAI((s) => s.openConversation)
  const newConversation = useAI((s) => s.newConversation)
  const renameConversation = useAI((s) => s.renameConversation)
  const removeConversation = useAI((s) => s.removeConversation)
  const removeDraft = useAI((s) => s.removeDraft)
  const project = useWorkspace((s) => s.projects.find((item) => item.id === s.activeProjectId))
  const [query, setQuery] = useState('')

  const list = useMemo(() => {
    const search = query.trim().toLowerCase()
    return conversations
      .filter((conversation) => conversation.projectId === projectId)
      .filter((conversation) => !search || conversation.title.toLowerCase().includes(search))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }, [conversations, projectId, query])
  const projectDrafts = drafts.filter((draft) => draft.projectId === projectId)

  const rename = async (id: string, title: string): Promise<void> => {
    const next = await askText(t('ai.history.renamePrompt'), title)
    if (next?.trim()) renameConversation(id, next)
  }

  return (
    <main className="ai-page ai-history-page">
      <div className="ai-page-inner">
        <p className="ai-page-intro">{t('ai.history.intro')}</p>

        <div className="ai-history-toolbar">
          <div className="ai-history-search">
            <Search />
            <input
              value={query}
              placeholder={t('ai.history.search')}
              onChange={(event) => setQuery(event.target.value)}
            />
            {query && (
              <button
                type="button"
                className="icon-btn"
                title={t('common.close')}
                aria-label={t('common.close')}
                onClick={() => setQuery('')}
              >
                <X />
              </button>
            )}
          </div>
          <button type="button" className="primary" onClick={newConversation}>
            <Plus />
            {t('ai.history.new')}
          </button>
        </div>

        <section className="ai-history-list">
          {conversations.filter((item) => item.projectId === projectId).length === 0 ? (
            <p className="muted">{t('ai.history.empty')}</p>
          ) : list.length === 0 ? (
            <p className="muted">{t('ai.history.noMatch')}</p>
          ) : (
            list.map((conversation) => {
              const Icon = AI_TYPE_ICONS[conversation.type]
              return (
                <article key={conversation.id} className="ai-history-item">
                  <span className={`ai-history-icon ${conversation.type}`}>
                    <Icon />
                  </span>
                  <button
                    type="button"
                    className="ai-history-main"
                    onClick={() => openConversation(conversation.id)}
                  >
                    <span className="ai-history-title">{conversation.title}</span>
                    <span className="ai-history-meta">
                      <span className={`badge ai-type-badge ${conversation.type}`}>
                        {t(AI_TYPE_KEYS[conversation.type])}
                      </span>
                      <span>
                        {t('ai.history.project')} · {project?.title ?? '—'}
                      </span>
                      <span>
                        {t('ai.history.created')} · {formatDate(conversation.createdAt, language)}
                      </span>
                      <span>
                        {t('ai.history.updated')} · {formatTime(conversation.updatedAt, language)}
                      </span>
                    </span>
                  </button>
                  <div className="row-actions always">
                    <button
                      type="button"
                      className="icon-btn"
                      title={t('ai.history.open')}
                      aria-label={t('ai.history.open')}
                      onClick={() => openConversation(conversation.id)}
                    >
                      <ArrowRight />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      title={t('ai.history.rename')}
                      aria-label={t('ai.history.rename')}
                      onClick={() => void rename(conversation.id, conversation.title)}
                    >
                      <Pencil />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      title={t('ai.history.delete')}
                      aria-label={t('ai.history.delete')}
                      onClick={() => {
                        if (
                          window.confirm(
                            t('ai.history.deleteConfirm', { name: conversation.title })
                          )
                        ) {
                          removeConversation(conversation.id)
                        }
                      }}
                    >
                      <Trash2 />
                    </button>
                  </div>
                </article>
              )
            })
          )}
        </section>

        <section className="ai-drafts">
          <h3>{t('ai.history.drafts')}</h3>
          {projectDrafts.length === 0 ? (
            <p className="muted">{t('ai.history.draftsEmpty')}</p>
          ) : (
            <div className="ai-draft-list">
              {projectDrafts.map((draft) => (
                <div key={draft.id} className="ai-draft">
                  <details>
                    <summary>
                      <span className="ai-draft-title">{draft.title}</span>
                      <span className="ai-draft-meta">
                        {t('ai.history.draftSource', { source: draft.source })} ·{' '}
                        {t('ai.history.draftSavedAt', {
                          time: formatTime(draft.createdAt, language)
                        })}
                      </span>
                    </summary>
                    <div className="ai-draft-content">{draft.content}</div>
                  </details>
                  <button
                    type="button"
                    className="icon-btn danger"
                    title={t('ai.history.deleteDraft')}
                    aria-label={t('ai.history.deleteDraft')}
                    onClick={() => {
                      if (
                        window.confirm(t('ai.history.deleteDraftConfirm', { name: draft.title }))
                      ) {
                        removeDraft(draft.id)
                      }
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
