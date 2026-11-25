import { useEffect, useState } from 'react'
import {
  Download,
  ListTree,
  Workflow,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Settings,
  SunMoon
} from 'lucide-react'
import { CharacterPanel } from './components/CharacterPanel'
import { EmptyWorkspace } from './components/EmptyWorkspace'
import { ProjectBar } from './components/ProjectBar'
import { PromptDialog } from './components/PromptDialog'
import { ResizeHandle } from './components/ResizeHandle'
import { ScriptEditor } from './components/ScriptEditor'
import { SettingsPage } from './components/SettingsPage'
import { SidebarTree } from './components/SidebarTree'
import { SnapshotPanel } from './components/SnapshotPanel'
import { FlowPage } from './flow/FlowPage'
import { OutlinePage } from './outline/OutlinePage'
import { VariablePanel } from './components/VariablePanel'
import { useOutline } from './stores/outline'
import { fitWidths, useLayout, useViewportWidth } from './stores/layout'
import { stepUiScale } from '../../shared/settings'
import { useSettings, useT } from './stores/settings'
import { promptNewProject, useWorkspace } from './stores/workspace'

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')

type Page = 'script' | 'outline' | 'flow' | 'settings'

function App(): React.JSX.Element {
  const t = useT()
  const activeProjectId = useWorkspace((s) => s.activeProjectId)
  const error = useWorkspace((s) => s.error)
  const clearError = useWorkspace((s) => s.clearError)
  const storedWidths = useLayout((s) => s.widths)
  const collapsed = useLayout((s) => s.collapsed)
  const toggleCollapsed = useLayout((s) => s.toggleCollapsed)
  const viewport = useViewportWidth()
  const updateSettings = useSettings((s) => s.update)
  const [page, setPage] = useState<Page>('script')
  const hasRight = Boolean(activeProjectId) && page === 'script'
  const showLeft = !collapsed.left
  const showRight = hasRight && !collapsed.right
  const widths = fitWidths(storedWidths, viewport, { left: showLeft, right: showRight })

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
        } else if (command === 'zoomIn' || command === 'zoomOut' || command === 'zoomReset') {
          const { settings, update } = useSettings.getState()
          const uiScale =
            command === 'zoomReset'
              ? 1
              : stepUiScale(settings.uiScale, command === 'zoomIn' ? 1 : -1)
          void update({ uiScale })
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
    <div className={`app platform-${window.api.platform} ${showLeft ? '' : 'left-collapsed'}`}>
      {showLeft && (
        <>
          <aside className="sidebar glass" style={{ width: widths.left }}>
            <div className="drag-region" />
            <SidebarContent page={page} setPage={setPage} onToggleTheme={toggleTheme} />
          </aside>
          <ResizeHandle side="left" />
        </>
      )}
      <div className="main-area">
        <div className="main-toolbar">
          <button
            className="icon-btn panel-toggle"
            onClick={() => toggleCollapsed('left')}
            title={t(showLeft ? 'layout.hideLeft' : 'layout.showLeft')}
            aria-label={t(showLeft ? 'layout.hideLeft' : 'layout.showLeft')}
            aria-pressed={showLeft}
          >
            {showLeft ? <PanelLeftClose /> : <PanelLeftOpen />}
          </button>
          <span className="toolbar-spacer" />
          {activeProjectId && (
            <button
              className="toolbar-btn"
              onClick={() => void useWorkspace.getState().exportProject(activeProjectId)}
              title={t('project.export')}
            >
              <Download />
              {t('project.exportShort')}
            </button>
          )}
          {hasRight && (
            <button
              className="icon-btn panel-toggle"
              onClick={() => toggleCollapsed('right')}
              title={t(showRight ? 'layout.hideRight' : 'layout.showRight')}
              aria-label={t(showRight ? 'layout.hideRight' : 'layout.showRight')}
              aria-pressed={showRight}
            >
              {showRight ? <PanelRightClose /> : <PanelRightOpen />}
            </button>
          )}
        </div>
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
          ) : activeProjectId && page === 'flow' ? (
            <FlowPage onClose={() => setPage('script')} onOpenScene={() => setPage('script')} />
          ) : activeProjectId ? (
            <ScriptEditor />
          ) : (
            <EmptyWorkspace onOpen={() => setPage('script')} />
          )}
        </div>
      </div>
      {showRight && (
        <>
          <ResizeHandle side="right" />
          <aside className="right-panel glass" style={{ width: widths.right }}>
            <div className="drag-region" />
            <CharacterPanel />
            <VariablePanel />
            <SnapshotPanel />
          </aside>
        </>
      )}
      <PromptDialog />
    </div>
  )
}

interface SidebarProps {
  page: Page
  setPage: React.Dispatch<React.SetStateAction<Page>>
  onToggleTheme(): void
}

function SidebarContent({ page, setPage, onToggleTheme }: SidebarProps): React.JSX.Element {
  const t = useT()
  const activeProjectId = useWorkspace((s) => s.activeProjectId)
  return (
    <>
      <ProjectBar onOpen={() => setPage('script')} />
      {activeProjectId && (
        <button
          className={`outline-btn ${page === 'outline' ? 'active' : ''}`}
          onClick={() => setPage((p) => (p === 'outline' ? 'script' : 'outline'))}
          title={t('outline.open')}
        >
          <ListTree />
          {t('outline.open')}
        </button>
      )}
      {activeProjectId && (
        <button
          className={`outline-btn ${page === 'flow' ? 'active' : ''}`}
          onClick={() => setPage((p) => (p === 'flow' ? 'script' : 'flow'))}
          title={t('flow.open')}
        >
          <Workflow />
          {t('flow.open')}
        </button>
      )}
      {activeProjectId && <SidebarTree onOpen={() => setPage('script')} />}
      <div className="sidebar-footer">
        <button
          className={`icon-btn settings-btn ${page === 'settings' ? 'active' : ''}`}
          onClick={() => setPage((p) => (p === 'settings' ? 'script' : 'settings'))}
          title={t('settings.open')}
        >
          <Settings />
          {t('settings.open')}
        </button>
        <button
          className="icon-btn theme-btn"
          onClick={onToggleTheme}
          title={t('settings.toggleTheme')}
        >
          <SunMoon />
        </button>
      </div>
    </>
  )
}

export default App
