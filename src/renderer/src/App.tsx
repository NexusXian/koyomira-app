import { useEffect, useState } from 'react'
import {
  BookMarked,
  CalendarClock,
  ChartColumn,
  ChevronRight,
  Download,
  Feather,
  FileDown,
  GitBranch,
  LayoutGrid,
  ListTree,
  Maximize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Settings,
  ShieldCheck,
  SunMoon,
  UserRound,
  Users,
  Workflow,
  type LucideIcon
} from 'lucide-react'
import type { MessageKey } from '../../shared/messages'
import { AccountPage } from './account/AccountPage'
import { LoginPage } from './account/LoginPage'
import { AnnotationPanel } from './components/AnnotationPanel'
import { CharacterPanel } from './components/CharacterPanel'
import { CloudAvatar } from './components/CloudAvatar'
import { CommandPalette } from './components/CommandPalette'
import { EmptyWorkspace } from './components/EmptyWorkspace'
import { ExportDialog } from './components/ExportDialog'
import { FocusBar } from './components/FocusBar'
import { HelpButton } from './components/HelpButton'
import { MenuButton } from './components/Menu'
import { ProjectBar } from './components/ProjectBar'
import { PromptDialog } from './components/PromptDialog'
import { ResizeHandle } from './components/ResizeHandle'
import { SceneBoard } from './components/SceneBoard'
import { SceneTabs } from './components/SceneTabs'
import { ScriptEditor } from './components/ScriptEditor'
import { SettingsPage } from './components/SettingsPage'
import { UpdatePrompt } from './components/UpdatePrompt'
import { SidebarTree } from './components/SidebarTree'
import { SnippetPanel } from './components/SnippetPanel'
import { SnapshotPanel } from './components/SnapshotPanel'
import { StatsPage } from './components/StatsPage'
import { TermsPage } from './components/TermsPage'
import { ThreadsPage } from './components/ThreadsPage'
import { TimelinePage } from './components/TimelinePage'
import { LintPage } from './components/LintPage'
import { BranchBar } from './branches/BranchBar'
import { BranchManager } from './branches/BranchManager'
import { AIAssistantPanel } from './ai/components/AIAssistantPanel'
import { AIWorkspacePage } from './ai/pages/AIWorkspacePage'
import { FlowPage } from './flow/FlowPage'
import { OutlinePage } from './outline/OutlinePage'
import { VariablePanel } from './components/VariablePanel'
import { TeamPage } from './team/TeamPage'
import { JoinTeamDialog } from './team/JoinTeamDialog'
import { WorkspaceSwitcher } from './team/WorkspaceSwitcher'
import { PresenceBar } from './team/PresenceBar'
import { useAnnotations } from './stores/annotations'
import { cloudName, useCloud } from './stores/cloud'
import { useHistory } from './stores/history'
import { fitWidths, useLayout, useViewportWidth } from './stores/layout'
import { useNav, type Page } from './stores/nav'
import { useOnboarding } from './stores/onboarding'
import { useOutline } from './stores/outline'
import { useOverlays } from './stores/overlays'
import { usePalette } from './stores/palette'
import { useSearch } from './stores/search'
import { useSettings, useT } from './stores/settings'
import { useTerms } from './stores/terms'
import { useThreads } from './stores/threads'
import { useTeam } from './stores/team'
import { useUpdater } from './stores/updater'
import { promptNewProject, useWorkspace } from './stores/workspace'
import { stepUiScale } from '../../shared/settings'

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')

const NAV: Array<{ page: Page; key: MessageKey; icon: LucideIcon }> = [
  { page: 'ai', key: 'nav.ai', icon: Feather },
  { page: 'outline', key: 'outline.open', icon: ListTree },
  { page: 'flow', key: 'flow.open', icon: Workflow },
  { page: 'board', key: 'board.open', icon: LayoutGrid },
  { page: 'lint', key: 'lint.open', icon: ShieldCheck },
  { page: 'terms', key: 'term.open', icon: BookMarked },
  { page: 'threads', key: 'thread.open', icon: GitBranch },
  { page: 'timeline', key: 'timeline.open', icon: CalendarClock },
  { page: 'stats', key: 'stats.open', icon: ChartColumn }
]

/** Pages with no document open; the AI page has its own chat. */
const NO_ASSISTANT: readonly Page[] = ['ai', 'login', 'settings', 'account', 'team']

/** Feature pages that offer their tutorial the first time they open. */
const PAGE_TOURS: Partial<Record<Page, 'ai' | 'settings'>> = {
  ai: 'ai',
  settings: 'settings'
}

function App(): React.JSX.Element {
  const t = useT()
  const activeProjectId = useWorkspace((s) => s.activeProjectId)
  const error = useWorkspace((s) => s.error)
  const clearError = useWorkspace((s) => s.clearError)
  const storedWidths = useLayout((s) => s.widths)
  const collapsed = useLayout((s) => s.collapsed)
  const assistantOpen = useLayout((s) => s.assistantOpen)
  const setAssistantOpen = useLayout((s) => s.setAssistantOpen)
  const showPanels = useLayout((s) => s.showPanels)
  const focusMode = useLayout((s) => s.focusMode)
  const toggleFocusMode = useLayout((s) => s.toggleFocusMode)
  const toggleCollapsed = useLayout((s) => s.toggleCollapsed)
  const paletteSession = usePalette((s) => s.session)
  const viewport = useViewportWidth()
  const updateSettings = useSettings((s) => s.update)
  const editorSurface = useSettings((s) => s.settings.editorSurface)
  const page = useNav((s) => s.page)
  const setPage = useNav((s) => s.setPage)
  const inTeam = useTeam((s) => Boolean(s.scope))
  const userId = useCloud((s) => s.status.user?.id ?? null)
  const exportOpen = useOverlays((s) => s.exportOpen)
  const branchOpen = useOverlays((s) => s.branchOpen)
  const joinOpen = useOverlays((s) => s.joinOpen)
  const setExportOpen = useOverlays((s) => s.setExportOpen)
  const setBranchOpen = useOverlays((s) => s.setBranchOpen)
  const setJoinOpen = useOverlays((s) => s.setJoinOpen)
  const [initialized, setInitialized] = useState(false)
  const hasRight = Boolean(activeProjectId) && page === 'script'
  const showLeft = !focusMode && !collapsed.left
  const canAssistant = Boolean(activeProjectId) && !NO_ASSISTANT.includes(page)
  const showAssistant = !focusMode && canAssistant && assistantOpen
  // The AI chat and the script panels share the right-hand slot; the chat has it while open.
  const showRight = !focusMode && hasRight && !collapsed.right && !showAssistant
  const widths = fitWidths(
    { ...storedWidths, right: showAssistant ? storedWidths.assistant : storedWidths.right },
    viewport,
    { left: showLeft, right: showRight || showAssistant }
  )
  const assistantLabel = t(assistantOpen ? 'ai.assistant.hide' : 'ai.assistant.show')

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        usePalette.getState().show(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(
    () =>
      window.api.app.onMenuCommand((command) => {
        const ws = useWorkspace.getState()
        if (command === 'newProject') {
          void promptNewProject().then((ok) => ok && useNav.getState().setPage('script'))
        } else if (command === 'importProject') {
          void ws.importProject().then((ok) => ok && useNav.getState().setPage('script'))
        } else if (command === 'save') {
          void ws.flush()
          void useOutline.getState().flush()
        } else if (command === 'exportProject' && ws.activeProjectId) {
          void ws.exportProject(ws.activeProjectId)
        } else if (command === 'undo' || command === 'redo') {
          // Reached when the focused element is not a script line; inputs keep their own undo.
          const target = document.activeElement as HTMLElement | null
          const isText =
            target instanceof HTMLInputElement ||
            target instanceof HTMLTextAreaElement ||
            Boolean(target?.isContentEditable)
          if (useNav.getState().page === 'script' && (!isText || target?.closest('li.line'))) {
            useHistory.getState()[command]()
          } else {
            document.execCommand(command)
          }
        } else if (command === 'find') {
          useNav.getState().setPage('script')
          useSearch.getState().show(true)
        } else if (command === 'focusMode') {
          useNav.getState().setPage('script')
          useLayout.getState().toggleFocusMode()
        } else if (command === 'commandPalette') {
          usePalette.getState().show(true)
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
    // The welcome dialog depends on the saved settings, so the UI waits for both loads.
    void Promise.allSettled([
      useSettings.getState().load(),
      useWorkspace.getState().loadProjects(),
      useCloud.getState().load()
    ]).then(() => {
      setInitialized(true)
      useOnboarding.getState().showWelcome()
    })
    const stopUpdates = window.api.updater.onState((next) =>
      useUpdater.setState({ state: next, loaded: true })
    )
    void useUpdater.getState().load()
    const stopFlush = window.api.app.onFlushRequest(async () => {
      const [lines, outline] = await Promise.all([
        useWorkspace.getState().flush(),
        useOutline.getState().flush()
      ])
      return lines && outline
    })
    return () => {
      stopUpdates()
      stopFlush()
    }
  }, [])

  // Feature pages offer a short tour the first time they are opened.
  useEffect(() => {
    if (!initialized) return
    const tour = PAGE_TOURS[page]
    if (tour) useOnboarding.getState().offer(tour)
  }, [initialized, page])

  // Teams belong to the signed-in account; they reload whenever the account changes.
  useEffect(() => {
    void useTeam.getState().load()
  }, [userId])

  // The glossary and the threads are read by the scene editor as well as their own pages; the
  // annotations by the scene editor and the side panel.
  useEffect(() => {
    if (!activeProjectId) return
    void useTerms.getState().load(activeProjectId)
    void useThreads.getState().load(activeProjectId)
    void useAnnotations.getState().load(activeProjectId)
  }, [activeProjectId])

  const toggleTheme = (): void => {
    void updateSettings({ theme: darkQuery.matches ? 'light' : 'dark' })
  }

  const toScript = (): void => setPage('script')

  if (!initialized) return <div className={`app platform-${window.api.platform}`} />

  if (page === 'login') {
    return (
      <div className={`app platform-${window.api.platform} auth-shell`}>
        <LoginPage onClose={() => setPage('script')} onDone={() => setPage('account')} />
        <PromptDialog />
      </div>
    )
  }

  return (
    <div
      className={`app platform-${window.api.platform} ${showLeft ? '' : 'left-collapsed'} ${
        focusMode ? 'focus-mode' : ''
      }`}
    >
      {focusMode && <FocusBar />}
      {showLeft && (
        <>
          <aside className="sidebar glass" style={{ width: widths.left }}>
            <div className="drag-region" />
            <SidebarContent onToggleTheme={toggleTheme} />
          </aside>
          <ResizeHandle side="left" />
        </>
      )}
      <div className="main-area" data-surface={editorSurface}>
        {!focusMode && (
          <div className="main-toolbar" data-tour="main-toolbar">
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
            <button
              className="icon-btn panel-toggle"
              data-tour="focus-button"
              onClick={() => {
                setPage('script')
                toggleFocusMode()
              }}
              title={t('focus.enter')}
              aria-label={t('focus.enter')}
            >
              <Maximize2 />
            </button>
            {activeProjectId && (
              <button
                className="toolbar-btn"
                title={t('branch.open')}
                onClick={() => setBranchOpen(true)}
              >
                <GitBranch />
                {t('branch.open')}
              </button>
            )}
            {activeProjectId && (
              <MenuButton
                className="toolbar-btn"
                title={t('export.menu')}
                align="end"
                items={[
                  {
                    key: 'project',
                    label: t('project.export'),
                    icon: <Download />,
                    onSelect: () => useWorkspace.getState().exportProject(activeProjectId)
                  },
                  {
                    key: 'script',
                    label: t('export.script'),
                    icon: <FileDown />,
                    onSelect: () => setExportOpen(true)
                  }
                ]}
              >
                <Download />
                {t('project.exportShort')}
              </MenuButton>
            )}
            <PresenceBar />
            {canAssistant && (
              <button
                className="icon-btn panel-toggle"
                onClick={() => {
                  if (assistantOpen) {
                    setAssistantOpen(false)
                  } else {
                    setAssistantOpen(true)
                    useOnboarding.getState().offer('assistant')
                  }
                }}
                title={assistantLabel}
                aria-label={assistantLabel}
                aria-pressed={assistantOpen}
              >
                <Feather />
              </button>
            )}
            {hasRight && (
              <button
                className="icon-btn panel-toggle"
                onClick={() => (showRight ? toggleCollapsed('right') : showPanels())}
                title={t(showRight ? 'layout.hideRight' : 'layout.showRight')}
                aria-label={t(showRight ? 'layout.hideRight' : 'layout.showRight')}
                aria-pressed={showRight}
              >
                {showRight ? <PanelRightClose /> : <PanelRightOpen />}
              </button>
            )}
          </div>
        )}
        {error && (
          <div className="error-bar" role="alert">
            {error}
            <button onClick={clearError}>{t('common.close')}</button>
          </div>
        )}
        {!focusMode && page === 'script' && activeProjectId && <SceneTabs />}
        {page === 'script' && activeProjectId && <BranchBar />}
        <div className="workspace">
          {focusMode ? (
            <ScriptEditor />
          ) : page === 'settings' ? (
            <SettingsPage onClose={toScript} />
          ) : page === 'account' ? (
            <AccountPage onClose={toScript} onLogin={() => setPage('login')} />
          ) : page === 'team' || !activeProjectId ? (
            inTeam ? (
              <TeamPage onClose={toScript} />
            ) : (
              <EmptyWorkspace onOpen={toScript} onJoinTeam={() => setJoinOpen(true)} />
            )
          ) : page === 'ai' ? (
            <AIWorkspacePage onOpenScene={toScript} />
          ) : page === 'outline' ? (
            <OutlinePage onClose={toScript} />
          ) : page === 'flow' ? (
            <FlowPage onClose={toScript} onOpenScene={toScript} />
          ) : page === 'board' ? (
            <SceneBoard onClose={toScript} />
          ) : page === 'lint' ? (
            <LintPage onClose={toScript} onOpenScene={toScript} />
          ) : page === 'terms' ? (
            <TermsPage onClose={toScript} onOpenScene={toScript} />
          ) : page === 'threads' ? (
            <ThreadsPage onClose={toScript} onOpenScene={toScript} />
          ) : page === 'timeline' ? (
            <TimelinePage onClose={toScript} onOpenScene={toScript} />
          ) : page === 'stats' ? (
            <StatsPage onClose={toScript} />
          ) : (
            <ScriptEditor />
          )}
        </div>
      </div>
      {showRight && (
        <>
          <ResizeHandle side="right" />
          <aside className="right-panel glass" style={{ width: widths.right }}>
            <div className="drag-region" />
            <AnnotationPanel />
            <CharacterPanel />
            <VariablePanel />
            <SnippetPanel />
            <SnapshotPanel />
          </aside>
        </>
      )}
      {showAssistant && (
        <>
          <ResizeHandle side="assistant" />
          <AIAssistantPanel width={widths.right} />
        </>
      )}
      {exportOpen && <ExportDialog onClose={() => setExportOpen(false)} />}
      {joinOpen && <JoinTeamDialog onClose={() => setJoinOpen(false)} />}
      {branchOpen && <BranchManager onClose={() => setBranchOpen(false)} />}
      <UpdatePrompt />
      <PromptDialog />
      <CommandPalette key={paletteSession} />
    </div>
  )
}

function SidebarContent({ onToggleTheme }: { onToggleTheme(): void }): React.JSX.Element {
  const t = useT()
  const activeProjectId = useWorkspace((s) => s.activeProjectId)
  const inTeam = useTeam((s) => Boolean(s.scope))
  const page = useNav((s) => s.page)
  const setPage = useNav((s) => s.setPage)
  const user = useCloud((s) => s.status.user)
  const updateStatus = useUpdater((s) => s.state.status)
  const updateWaiting = updateStatus === 'available' || updateStatus === 'downloaded'
  const settingsLabel = t(updateWaiting ? 'settings.openWithUpdate' : 'settings.open')
  return (
    <>
      <WorkspaceSwitcher onOpen={() => setPage('script')} />
      <ProjectBar onOpen={() => setPage('script')} />
      {inTeam && (
        <nav className="nav-grid" aria-label={t('nav.label')}>
          <button
            className={`nav-btn ${page === 'team' ? 'active' : ''}`}
            aria-current={page === 'team' ? 'page' : undefined}
            onClick={() => setPage((p) => (p === 'team' ? 'script' : 'team'))}
            title={t('team.home')}
          >
            <Users />
            <span>{t('team.home')}</span>
          </button>
        </nav>
      )}
      {activeProjectId && (
        <nav className="nav-grid" data-tour="nav-grid" aria-label={t('nav.label')}>
          {NAV.map(({ page: target, key, icon: Icon }) => (
            <button
              key={target}
              className={`nav-btn ${page === target ? 'active' : ''}`}
              aria-current={page === target ? 'page' : undefined}
              onClick={() => setPage((p) => (p === target ? 'script' : target))}
              title={t(key)}
            >
              <Icon />
              <span>{t(key)}</span>
            </button>
          ))}
        </nav>
      )}
      {activeProjectId && <SidebarTree onOpen={() => setPage('script')} />}
      <div className="sidebar-footer">
        <div className="sidebar-footer-row">
          <button
            className={`icon-btn settings-btn ${page === 'settings' ? 'active' : ''}`}
            onClick={() => setPage((p) => (p === 'settings' ? 'script' : 'settings'))}
            title={settingsLabel}
            aria-label={settingsLabel}
          >
            <Settings />
            {t('settings.open')}
            {updateWaiting && <span className="settings-badge" aria-hidden="true" />}
          </button>
          <HelpButton />
          <button
            className="icon-btn theme-btn"
            onClick={onToggleTheme}
            title={t('settings.toggleTheme')}
          >
            <SunMoon />
          </button>
        </div>
        <button
          className={`sidebar-account ${page === 'account' ? 'active' : ''}`}
          title={user ? t('account.title') : t('account.signIn')}
          onClick={() => setPage(user ? 'account' : 'login')}
        >
          <span className="sidebar-account-avatar">
            {user ? (
              <CloudAvatar name={cloudName(user)} avatar={user.avatar} />
            ) : (
              <span className="cloud-avatar guest">
                <UserRound />
              </span>
            )}
          </span>
          <span className="sidebar-account-text">
            <span className="sidebar-account-name">
              {user ? cloudName(user) : t('account.signIn')}
            </span>
            <span className="sidebar-account-hint">
              {user ? user.email : t('account.guestHint')}
            </span>
          </span>
          <ChevronRight />
        </button>
      </div>
    </>
  )
}

export default App
