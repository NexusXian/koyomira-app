import { Feather, PanelRightClose, PanelRightOpen, SquarePen, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { ID } from '../../../../shared/types'
import { useT } from '../../stores/settings'
import { useWorkspace } from '../../stores/workspace'
import { AICharacterDetail } from '../components/AICharacterDetail'
import { AIContextPanel } from '../components/AIContextPanel'
import {
  resolveContextRefs,
  useAIContextGroups,
  useAIContextLineRefs,
  useAIProjectData,
  useAIProjectLineIds
} from '../data'
import { AI_NAV, AI_VIEW_KEYS } from '../meta'
import { useAI } from '../store'
import { AIAnalysisPage } from './AIAnalysisPage'
import { AIChatPage } from './AIChatPage'
import { AIHistoryPage } from './AIHistoryPage'
import { AIRoleAnalysisPage } from './AIRoleAnalysisPage'
import { AIToolsPage } from './AIToolsPage'

export function AIWorkspacePage({ onOpenScene }: { onOpenScene(): void }): React.JSX.Element {
  const t = useT()
  const projectId = useWorkspace((s) => s.activeProjectId)
  const data = useAIProjectData()
  const groups = useAIContextGroups(data)
  const lineRefs = useAIContextLineRefs(data)
  const lineIds = useAIProjectLineIds(data)
  const view = useAI((s) => s.view)
  const contextPanelOpen = useAI((s) => s.contextPanelOpen)
  const conversations = useAI((s) => s.conversations)
  const activeConversationId = useAI((s) => s.activeConversationId)
  const setView = useAI((s) => s.setView)
  const setProject = useAI((s) => s.setProject)
  const toggleContextPanel = useAI((s) => s.toggleContextPanel)
  const newConversation = useAI((s) => s.newConversation)
  const [characterId, setCharacterId] = useState<ID | null>(null)

  const conversation = conversations.find((item) => item.id === activeConversationId) ?? null
  const selectedIds = conversation?.contextIds
  const contextRefs = useMemo(
    () => resolveContextRefs(selectedIds ?? [], groups, lineRefs),
    [selectedIds, groups, lineRefs]
  )
  const liveKey = useMemo(
    () =>
      groups
        .flatMap((group) => group.items.map((item) => item.id))
        .sort()
        .join('|'),
    [groups]
  )
  const character = characterId
    ? (data.characters.find((item) => item.id === characterId) ?? null)
    : null

  useEffect(() => {
    if (!projectId) return
    setProject(projectId, data)
  }, [projectId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!projectId || !data.ready || !liveKey) return
    useAI.getState().pruneContexts(new Set(liveKey.split('|')), lineIds)
  }, [projectId, data.ready, liveKey, lineIds])

  if (!data.project) {
    return (
      <main className="editor ai-no-project">
        <p className="muted">{t('ai.noProject')}</p>
      </main>
    )
  }

  return (
    <div className="ai-shell">
      <nav className="ai-nav" aria-label={t('ai.title')} data-tour="ai-nav">
        <div className="ai-nav-brand">
          <span className="ai-nav-mark">
            <Feather />
          </span>
          <span>
            <strong>{t('ai.title')}</strong>
            <small>{t('ai.subtitle')}</small>
          </span>
        </div>
        <div className="ai-nav-list">
          {AI_NAV.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.view}
                type="button"
                className={`ai-nav-btn ${view === item.view ? 'active' : ''}`}
                aria-current={view === item.view ? 'page' : undefined}
                onClick={() => setView(item.view)}
                title={t(item.labelKey)}
              >
                <Icon />
                <span>{t(item.labelKey)}</span>
              </button>
            )
          })}
        </div>
        <div className="ai-nav-foot">
          <span>{t('ai.project')}</span>
          <strong title={data.project.title}>{data.project.title}</strong>
        </div>
      </nav>

      <section className="ai-main">
        <header className="ai-topbar" data-tour="ai-topbar">
          <div className="ai-topbar-title">
            <h1>{t(AI_VIEW_KEYS[view])}</h1>
            <span>{data.project.title}</span>
          </div>
          <span className="toolbar-spacer" />
          <button
            type="button"
            className="icon-btn"
            title={t('ai.chat.new')}
            aria-label={t('ai.chat.new')}
            onClick={newConversation}
          >
            <SquarePen />
          </button>
          <button
            type="button"
            className="icon-btn"
            title={t('ai.backToScript')}
            aria-label={t('ai.backToScript')}
            onClick={onOpenScene}
          >
            <X />
          </button>
          <button
            type="button"
            className="icon-btn"
            title={t(contextPanelOpen ? 'ai.context.collapse' : 'ai.context.expand')}
            aria-label={t(contextPanelOpen ? 'ai.context.collapse' : 'ai.context.expand')}
            aria-pressed={contextPanelOpen}
            onClick={toggleContextPanel}
          >
            {contextPanelOpen ? <PanelRightClose /> : <PanelRightOpen />}
          </button>
        </header>

        {view === 'chat' ? (
          <AIChatPage data={data} contextRefs={contextRefs} />
        ) : view === 'tools' ? (
          <AIToolsPage data={data} contextRefs={contextRefs} onOpenScene={onOpenScene} />
        ) : view === 'analysis' ? (
          <AIAnalysisPage data={data} onOpenScene={onOpenScene} onOpenCharacter={setCharacterId} />
        ) : view === 'roles' ? (
          <AIRoleAnalysisPage data={data} onOpenCharacter={setCharacterId} />
        ) : (
          <AIHistoryPage />
        )}
      </section>

      {contextPanelOpen && (
        <>
          <div className="ai-context-backdrop" onClick={toggleContextPanel} />
          <AIContextPanel
            groups={groups}
            lineRefs={lineRefs}
            characters={data.characters}
            onOpenCharacter={setCharacterId}
            onClose={toggleContextPanel}
          />
        </>
      )}

      {character && (
        <AICharacterDetail character={character} onClose={() => setCharacterId(null)} />
      )}
    </div>
  )
}
