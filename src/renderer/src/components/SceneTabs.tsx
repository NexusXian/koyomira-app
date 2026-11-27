import { RotateCcw, X } from 'lucide-react'
import { useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'

/** Open scenes above the editor; switching flushes and reloads the scene. */
export function SceneTabs(): React.JSX.Element | null {
  const t = useT()
  const tabs = useWorkspace((s) => s.tabs)
  const closedTabs = useWorkspace((s) => s.closedTabs)
  const activeChapterId = useWorkspace((s) => s.activeChapterId)
  const chapters = useWorkspace((s) => s.chapters)
  const switchTab = useWorkspace((s) => s.switchTab)
  const closeTab = useWorkspace((s) => s.closeTab)
  const reopenClosedTab = useWorkspace((s) => s.reopenClosedTab)

  if (tabs.length === 0) return null
  const title = (id: string): string => chapters.find((c) => c.id === id)?.title ?? '?'

  return (
    <div className="scene-tabs" role="tablist" data-tour="scene-tabs" aria-label={t('tab.list')}>
      {tabs.map((id) => (
        <div key={id} className={`scene-tab ${id === activeChapterId ? 'active' : ''}`}>
          <button
            type="button"
            role="tab"
            aria-selected={id === activeChapterId}
            className="scene-tab-name"
            title={title(id)}
            onClick={() => void switchTab(id)}
            onAuxClick={(e) => {
              if (e.button === 1) void closeTab(id)
            }}
          >
            {title(id)}
          </button>
          <button
            type="button"
            className="scene-tab-close"
            title={t('tab.close')}
            aria-label={t('tab.close')}
            onClick={() => void closeTab(id)}
          >
            <X />
          </button>
        </div>
      ))}
      {closedTabs.length > 0 && (
        <button
          type="button"
          className="scene-tab-reopen"
          title={t('tab.reopen')}
          aria-label={t('tab.reopen')}
          onClick={() => void reopenClosedTab()}
        >
          <RotateCcw />
        </button>
      )}
    </div>
  )
}
