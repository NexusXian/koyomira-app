import {
  BookMarked,
  Bot,
  CalendarClock,
  Camera,
  ChartColumn,
  Check,
  ClipboardCopy,
  Cloud,
  Command,
  Compass,
  Database,
  Download,
  Feather,
  FolderOpen,
  GitBranch,
  GitCompare,
  GitMerge,
  Keyboard,
  LayoutGrid,
  Layers,
  ListChecks,
  ListTree,
  Maximize2,
  MessageSquareText,
  NotebookPen,
  Palette,
  PanelsTopLeft,
  PenLine,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Users,
  UsersRound,
  Variable,
  Workflow,
  type LucideIcon
} from 'lucide-react'
import type { MessageKey } from '../../../shared/messages'
import { useAI } from '../ai/store'
import { useCloud } from '../stores/cloud'
import { useLayout, type PanelKey } from '../stores/layout'
import type { Page } from '../stores/nav'
import { useOverlays } from '../stores/overlays'
import { useTeam } from '../stores/team'
import { useWorkspace } from '../stores/workspace'

export interface TourStep {
  id: string
  /** CSS selector of the highlighted element, marked with a `data-tour` attribute. */
  target: string
  titleKey: MessageKey
  descriptionKey: MessageKey
  placement: 'top' | 'bottom' | 'left' | 'right'
  icon: LucideIcon
  /** Page that shows the target; the tour opens it before looking for the element. */
  route?: Page
  /** Steps whose precondition fails are left out, e.g. sidebar sections while it is collapsed. */
  when?(): boolean
  /** Makes the target visible, e.g. unfolds a folded right-panel section. */
  prepare?(): void
}

export type TourId =
  'basics' | 'features' | 'assistant' | 'ai' | 'branch' | 'export' | 'settings' | 'cloud' | 'team'

const hasProject = (): boolean => Boolean(useWorkspace.getState().activeProjectId)
const sidebarOpen = (): boolean => !useLayout.getState().collapsed.left
const rightPanelOpen = (): boolean =>
  hasProject() && !useLayout.getState().collapsed.right && !useLayout.getState().assistantOpen
const sceneOpen = (): boolean => Boolean(useWorkspace.getState().activeChapterId)
const tabsOpen = (): boolean => useWorkspace.getState().tabs.length > 0
const expand = (id: PanelKey) => (): void => useLayout.getState().expandSection(id)
const signedIn = (): boolean => Boolean(useCloud.getState().status.user)
const inTeam = (): boolean => Boolean(useTeam.getState().scope)
const hasBranches = (): boolean => useWorkspace.getState().branches.length > 0
const openAssistant = (): void => useLayout.getState().setAssistantOpen(true)
const openBranchManager = (): void => useOverlays.getState().setBranchOpen(true)
const openExport = (): void => useOverlays.getState().setExportOpen(true)
const openContext = (): void => {
  if (!useAI.getState().contextPanelOpen) useAI.getState().toggleContextPanel()
}

const basics: TourStep[] = [
  {
    id: 'project',
    target: '[data-tour="project-bar"]',
    titleKey: 'tour.project.title',
    descriptionKey: 'tour.project.description',
    placement: 'right',
    icon: FolderOpen,
    when: sidebarOpen
  },
  {
    id: 'first-project',
    target: '[data-tour="welcome-cards"]',
    titleKey: 'tour.firstProject.title',
    descriptionKey: 'tour.firstProject.description',
    placement: 'top',
    icon: Plus,
    route: 'script',
    when: () => !hasProject()
  },
  {
    id: 'tree',
    target: '[data-tour="chapter-tree"]',
    titleKey: 'tour.tree.title',
    descriptionKey: 'tour.tree.description',
    placement: 'right',
    icon: ListTree,
    when: () => hasProject() && sidebarOpen()
  },
  {
    id: 'script',
    target: '[data-tour="script-editor"]',
    titleKey: 'tour.script.title',
    descriptionKey: 'tour.script.description',
    placement: 'top',
    icon: PenLine,
    route: 'script',
    when: hasProject
  },
  {
    id: 'tabs',
    target: '[data-tour="scene-tabs"]',
    titleKey: 'tour.tabs.title',
    descriptionKey: 'tour.tabs.description',
    placement: 'bottom',
    icon: PanelsTopLeft,
    route: 'script',
    when: () => hasProject() && sceneOpen() && tabsOpen()
  },
  {
    id: 'outline',
    target: '[data-tour="outline-page"] .editor-head',
    titleKey: 'tour.outline.title',
    descriptionKey: 'tour.outline.description',
    placement: 'top',
    icon: NotebookPen,
    route: 'outline',
    when: hasProject
  },
  {
    id: 'characters',
    target: '[data-tour="character-panel"]',
    titleKey: 'tour.characters.title',
    descriptionKey: 'tour.characters.description',
    placement: 'left',
    icon: Users,
    route: 'script',
    when: rightPanelOpen,
    prepare: expand('characters')
  },
  {
    id: 'variables',
    target: '[data-tour="variable-panel"]',
    titleKey: 'tour.variables.title',
    descriptionKey: 'tour.variables.description',
    placement: 'left',
    icon: Variable,
    when: rightPanelOpen,
    prepare: expand('variables')
  },
  {
    id: 'snippets',
    target: '[data-tour="snippet-panel"]',
    titleKey: 'tour.snippets.title',
    descriptionKey: 'tour.snippets.description',
    placement: 'left',
    icon: ClipboardCopy,
    route: 'script',
    when: rightPanelOpen,
    prepare: expand('snippets')
  },
  {
    id: 'snapshots',
    target: '[data-tour="snapshot-panel"]',
    titleKey: 'tour.snapshots.title',
    descriptionKey: 'tour.snapshots.description',
    placement: 'left',
    icon: Camera,
    when: () => rightPanelOpen() && sceneOpen(),
    prepare: expand('snapshots')
  },
  {
    id: 'focus',
    target: '[data-tour="focus-button"]',
    titleKey: 'tour.focus.title',
    descriptionKey: 'tour.focus.description',
    placement: 'bottom',
    icon: Maximize2,
    route: 'script',
    when: hasProject
  },
  {
    id: 'palette',
    target: '[data-tour="main-toolbar"]',
    titleKey: 'tour.palette.title',
    descriptionKey: 'tour.palette.description',
    placement: 'bottom',
    icon: Command,
    route: 'script',
    when: hasProject
  }
]

const features: TourStep[] = [
  {
    id: 'nav',
    target: '[data-tour="nav-grid"]',
    titleKey: 'tour.nav.title',
    descriptionKey: 'tour.nav.description',
    placement: 'right',
    icon: Compass,
    route: 'script',
    when: () => hasProject() && sidebarOpen()
  },
  {
    id: 'flow',
    target: '[data-tour="flow-page"] .editor-head',
    titleKey: 'tour.flow.title',
    descriptionKey: 'tour.flow.description',
    placement: 'top',
    icon: Workflow,
    route: 'flow',
    when: hasProject
  },
  {
    id: 'board',
    target: '[data-tour="board-page"] .editor-head',
    titleKey: 'tour.board.title',
    descriptionKey: 'tour.board.description',
    placement: 'top',
    icon: LayoutGrid,
    route: 'board',
    when: hasProject
  },
  {
    id: 'lint',
    target: '[data-tour="lint-page"] .editor-head',
    titleKey: 'tour.lint.title',
    descriptionKey: 'tour.lint.description',
    placement: 'top',
    icon: ShieldCheck,
    route: 'lint',
    when: hasProject
  },
  {
    id: 'terms',
    target: '[data-tour="terms-page"] .editor-head',
    titleKey: 'tour.terms.title',
    descriptionKey: 'tour.terms.description',
    placement: 'top',
    icon: BookMarked,
    route: 'terms',
    when: hasProject
  },
  {
    id: 'threads',
    target: '[data-tour="threads-page"] .editor-head',
    titleKey: 'tour.threads.title',
    descriptionKey: 'tour.threads.description',
    placement: 'top',
    icon: GitBranch,
    route: 'threads',
    when: hasProject
  },
  {
    id: 'timeline',
    target: '[data-tour="timeline-page"] .editor-head',
    titleKey: 'tour.timeline.title',
    descriptionKey: 'tour.timeline.description',
    placement: 'top',
    icon: CalendarClock,
    route: 'timeline',
    when: hasProject
  },
  {
    id: 'stats',
    target: '[data-tour="stats-page"] .editor-head',
    titleKey: 'tour.stats.title',
    descriptionKey: 'tour.stats.description',
    placement: 'top',
    icon: ChartColumn,
    route: 'stats',
    when: hasProject
  },
  {
    id: 'annotations',
    target: '[data-tour="annotation-panel"]',
    titleKey: 'tour.annotations.title',
    descriptionKey: 'tour.annotations.description',
    placement: 'left',
    icon: StickyNote,
    route: 'script',
    when: rightPanelOpen,
    prepare: expand('annotations')
  },
  {
    id: 'search',
    target: '[data-tour="search-button"]',
    titleKey: 'tour.search.title',
    descriptionKey: 'tour.search.description',
    placement: 'bottom',
    icon: Search,
    route: 'script',
    when: () => hasProject() && sceneOpen()
  }
]

const assistant: TourStep[] = [
  {
    id: 'assistant-panel',
    target: '[data-tour="assistant-panel"]',
    titleKey: 'tour.assistant.panel.title',
    descriptionKey: 'tour.assistant.panel.description',
    placement: 'left',
    icon: Feather,
    route: 'script',
    when: hasProject,
    prepare: openAssistant
  },
  {
    id: 'assistant-reading',
    target: '[data-tour="assistant-reading"]',
    titleKey: 'tour.assistant.reading.title',
    descriptionKey: 'tour.assistant.reading.description',
    placement: 'left',
    icon: Layers,
    when: () => hasProject() && sceneOpen()
  },
  {
    id: 'assistant-input',
    target: '[data-tour="assistant-input"]',
    titleKey: 'tour.assistant.input.title',
    descriptionKey: 'tour.assistant.input.description',
    placement: 'left',
    icon: MessageSquareText,
    when: hasProject
  }
]

const ai: TourStep[] = [
  {
    id: 'ai-nav',
    target: '[data-tour="ai-nav"]',
    titleKey: 'tour.ai.nav.title',
    descriptionKey: 'tour.ai.nav.description',
    placement: 'right',
    icon: Bot,
    route: 'ai',
    when: hasProject
  },
  {
    id: 'ai-topbar',
    target: '[data-tour="ai-topbar"]',
    titleKey: 'tour.ai.topbar.title',
    descriptionKey: 'tour.ai.topbar.description',
    placement: 'bottom',
    icon: Sparkles,
    route: 'ai',
    when: hasProject
  },
  {
    id: 'ai-context',
    target: '[data-tour="ai-context-panel"]',
    titleKey: 'tour.ai.context.title',
    descriptionKey: 'tour.ai.context.description',
    placement: 'left',
    icon: Layers,
    route: 'ai',
    when: hasProject,
    prepare: openContext
  },
  {
    id: 'ai-chat',
    target: '[data-tour="ai-chat-input"]',
    titleKey: 'tour.ai.chat.title',
    descriptionKey: 'tour.ai.chat.description',
    placement: 'top',
    icon: MessageSquareText,
    route: 'ai',
    when: hasProject,
    prepare: () => useAI.getState().setView('chat')
  }
]

const branch: TourStep[] = [
  {
    id: 'branch-head',
    target: '[data-tour="branch-head"]',
    titleKey: 'tour.branch.head.title',
    descriptionKey: 'tour.branch.head.description',
    placement: 'bottom',
    icon: GitBranch,
    when: hasProject,
    prepare: openBranchManager
  },
  {
    id: 'branch-list',
    target: '[data-tour="branch-list"]',
    titleKey: 'tour.branch.list.title',
    descriptionKey: 'tour.branch.list.description',
    placement: 'top',
    icon: GitMerge,
    when: hasProject
  },
  {
    id: 'branch-actions',
    target: '[data-tour="branch-actions"]',
    titleKey: 'tour.branch.actions.title',
    descriptionKey: 'tour.branch.actions.description',
    placement: 'left',
    icon: GitCompare,
    when: () => hasProject() && hasBranches()
  }
]

const exportTour: TourStep[] = [
  {
    id: 'export-formats',
    target: '[data-tour="export-formats"]',
    titleKey: 'tour.export.formats.title',
    descriptionKey: 'tour.export.formats.description',
    placement: 'bottom',
    icon: Download,
    when: hasProject,
    prepare: openExport
  },
  {
    id: 'export-scope',
    target: '[data-tour="export-scope"]',
    titleKey: 'tour.export.scope.title',
    descriptionKey: 'tour.export.scope.description',
    placement: 'right',
    icon: ListTree,
    when: hasProject
  },
  {
    id: 'export-options',
    target: '[data-tour="export-options"]',
    titleKey: 'tour.export.options.title',
    descriptionKey: 'tour.export.options.description',
    placement: 'right',
    icon: ListChecks,
    when: hasProject
  },
  {
    id: 'export-actions',
    target: '[data-tour="export-actions"]',
    titleKey: 'tour.export.actions.title',
    descriptionKey: 'tour.export.actions.description',
    placement: 'top',
    icon: Check,
    when: hasProject
  }
]

const settingsTour: TourStep[] = [
  {
    id: 'settings-page',
    target: '[data-tour="settings-page"] .editor-head',
    titleKey: 'tour.settings.page.title',
    descriptionKey: 'tour.settings.page.description',
    placement: 'bottom',
    icon: Settings,
    route: 'settings'
  },
  {
    id: 'settings-appearance',
    target: '[data-tour="settings-appearance"]',
    titleKey: 'tour.settings.appearance.title',
    descriptionKey: 'tour.settings.appearance.description',
    placement: 'right',
    icon: Palette,
    route: 'settings'
  },
  {
    id: 'settings-ai',
    target: '[data-tour="settings-ai"]',
    titleKey: 'tour.settings.ai.title',
    descriptionKey: 'tour.settings.ai.description',
    placement: 'right',
    icon: Bot,
    route: 'settings'
  },
  {
    id: 'settings-cloud',
    target: '[data-tour="settings-cloud"]',
    titleKey: 'tour.settings.cloud.title',
    descriptionKey: 'tour.settings.cloud.description',
    placement: 'right',
    icon: Cloud,
    route: 'settings'
  },
  {
    id: 'settings-backup',
    target: '[data-tour="settings-backup"]',
    titleKey: 'tour.settings.backup.title',
    descriptionKey: 'tour.settings.backup.description',
    placement: 'right',
    icon: Database,
    route: 'settings'
  },
  {
    id: 'settings-shortcuts',
    target: '[data-tour="settings-shortcuts"]',
    titleKey: 'tour.settings.shortcuts.title',
    descriptionKey: 'tour.settings.shortcuts.description',
    placement: 'right',
    icon: Keyboard,
    route: 'settings'
  },
  {
    id: 'settings-update',
    target: '[data-tour="settings-update"]',
    titleKey: 'tour.settings.update.title',
    descriptionKey: 'tour.settings.update.description',
    placement: 'right',
    icon: RefreshCw,
    route: 'settings'
  }
]

const cloud: TourStep[] = [
  {
    id: 'cloud-page',
    target: '[data-tour="account-page"] .editor-head',
    titleKey: 'tour.cloud.page.title',
    descriptionKey: 'tour.cloud.page.description',
    placement: 'bottom',
    icon: Cloud,
    route: 'account'
  },
  {
    id: 'cloud-workspaces',
    target: '[data-tour="account-workspaces"]',
    titleKey: 'tour.cloud.workspaces.title',
    descriptionKey: 'tour.cloud.workspaces.description',
    placement: 'right',
    icon: FolderOpen,
    route: 'account',
    when: signedIn
  },
  {
    id: 'cloud-teams',
    target: '[data-tour="account-teams"]',
    titleKey: 'tour.cloud.teams.title',
    descriptionKey: 'tour.cloud.teams.description',
    placement: 'right',
    icon: UsersRound,
    route: 'account',
    when: signedIn
  },
  {
    id: 'cloud-sync',
    target: '[data-tour="account-sync"]',
    titleKey: 'tour.cloud.sync.title',
    descriptionKey: 'tour.cloud.sync.description',
    placement: 'top',
    icon: RefreshCw,
    route: 'account',
    when: signedIn
  }
]

const team: TourStep[] = [
  {
    id: 'team-head',
    target: '[data-tour="team-head"]',
    titleKey: 'tour.team.head.title',
    descriptionKey: 'tour.team.head.description',
    placement: 'bottom',
    icon: Users,
    route: 'team',
    when: inTeam
  },
  {
    id: 'team-tabs',
    target: '[data-tour="team-tabs"]',
    titleKey: 'tour.team.tabs.title',
    descriptionKey: 'tour.team.tabs.description',
    placement: 'bottom',
    icon: PanelsTopLeft,
    route: 'team',
    when: inTeam
  }
]

export const TOURS: Record<TourId, TourStep[]> = {
  basics,
  features,
  assistant,
  ai,
  branch,
  export: exportTour,
  settings: settingsTour,
  cloud,
  team
}
