import { useEffect, useState } from 'react'
import { CharacterPanel } from './components/CharacterPanel'
import { ProjectBar } from './components/ProjectBar'
import { PromptDialog } from './components/PromptDialog'
import { ResizeHandle } from './components/ResizeHandle'
import { ScriptEditor } from './components/ScriptEditor'
import { SettingsPage } from './components/SettingsPage'
import { SidebarTree } from './components/SidebarTree'
import { SnapshotPanel } from './components/SnapshotPanel'
import { OutlinePage } from './outline/OutlinePage'
import { useOutline } from './stores/outline'
import { fitWidths, useLayout, useViewportWidth } from './stores/layout'
import { useSettings, useT } from './stores/settings'
import { promptNewProject, useWorkspace } from './stores/workspace'

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')

type Page = 'script' | 'outline' | 'settings'

function App(): React.JSX.Element {
  const t = useT()
  const activeProjectId = useWorkspace((s) => s.activeProjectId)
  const error = useWorkspace((s) => s.error)
  const clearError = useWorkspace((s) => s.clearError)
  const storedWidths = useLayout((s) => s.widths)
  const viewport = useViewportWidth()
  const updateSettings = useSettings((s) => s.update)
  const [page, setPage] = useState<Page>('script')
  const showRight = Boolean(activeProjectId) && page === 'script'
  const widths = fitWidths(storedWidths, viewport, showRight)

  useEffect(
    () =>
      window.api.app.onMenuCommand((command) => {
        const ws = useWorkspace.getState()
        if (command === 'newProject') {
          void promptNewProject().then((ok) => ok && setPage('script'))
        } else if (command === 'importProject') {
          void ws.importProject().then((ok) => ok && setPage('script'))
        } else if (command === 'save') {
          void ws.flush()
          void useOutline.getState().flush()
        } else if (command === 'exportProject' && ws.activeProjectId) {
          void ws.exportProject(ws.activeProjectId)
        }
      }),
    []
  )

  useEffect(() => {
    void useSettings.getState().load()
    void useWorkspace.getState().loadProjects()
    return window.api.app.onFlushRequest(async () => {
      const [lines, outline] = await Promise.all([
        useWorkspace.getState().flush(),
        useOutline.getState().flush()
      ])
      return lines && outline
    })
  }, [])

  const toggleTheme = (): void => {
    void updateSettings({ theme: darkQuery.matches ? 'light' : 'dark' })
  }

  return (
    <div className={`app platform-${window.api.platform}`}>
      <aside className="sidebar glass" style={{ width: widths.left }}>
        <div className="drag-region" />
        <ProjectBar onOpen={() => setPage('script')} />
        {activeProjectId && (
          <button
            className={`outline-btn ${page === 'outline' ? 'active' : ''}`}
            onClick={() => setPage((p) => (p === 'outline' ? 'script' : 'outline'))}
            title={t('outline.open')}
          >
            ☰ {t('outline.open')}
          </button>
        )}
        {activeProjectId && <SidebarTree onOpen={() => setPage('script')} />}
        <div className="sidebar-footer">
          <button
            className={`icon-btn settings-btn ${page === 'settings' ? 'active' : ''}`}
            onClick={() => setPage((p) => (p === 'settings' ? 'script' : 'settings'))}
            title={t('settings.open')}
          >
            ⚙ {t('settings.open')}
          </button>
          <button
            className="icon-btn theme-btn"
            onClick={toggleTheme}
            title={t('settings.toggleTheme')}
          >
            ◐
          </button>
        </div>
      </aside>
      <ResizeHandle side="left" />
      <div className="main-area">
        <div className="drag-region" />
        {error && (
          <div className="error-bar" role="alert">
            {error}
            <button onClick={clearError}>{t('common.close')}</button>
          </div>
        )}
        <div className="workspace">
          {page === 'settings' ? (
            <SettingsPage onClose={() => setPage('script')} />
          ) : activeProjectId && page === 'outline' ? (
            <OutlinePage onClose={() => setPage('script')} />
          ) : activeProjectId ? (
            <ScriptEditor />
          ) : (
            <main className="editor empty">{t('app.emptyProject')}</main>
          )}
        </div>
      </div>
      {showRight && (
        <>
          <ResizeHandle side="right" />
          <aside className="right-panel glass" style={{ width: widths.right }}>
            <div className="drag-region" />
            <CharacterPanel />
            <SnapshotPanel />
          </aside>
        </>
      )}
      <PromptDialog />
    </div>
  )
}

export default App
