import {
  BookMarked,
  CalendarClock,
  Camera,
  ChartColumn,
  ClipboardCopy,
  Command,
  Compass,
  FolderOpen,
  GitBranch,
  LayoutGrid,
  ListTree,
  Maximize2,
  NotebookPen,
  PanelsTopLeft,
  PenLine,
  Plus,
  Search,
  ShieldCheck,
  StickyNote,
  Users,
  Variable,
  Workflow,
  type LucideIcon
} from 'lucide-react'
import type { MessageKey } from '../../../shared/messages'
import { useLayout, type PanelKey } from '../stores/layout'
import type { Page } from '../stores/nav'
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

export type TourId = 'basics' | 'features'

const hasProject = (): boolean => Boolean(useWorkspace.getState().activeProjectId)
const sidebarOpen = (): boolean => !useLayout.getState().collapsed.left
const rightPanelOpen = (): boolean => hasProject() && !useLayout.getState().collapsed.right
const sceneOpen = (): boolean => Boolean(useWorkspace.getState().activeChapterId)
const tabsOpen = (): boolean => useWorkspace.getState().tabs.length > 0
const expand = (id: PanelKey) => (): void => useLayout.getState().expandSection(id)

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

export const TOURS: Record<TourId, TourStep[]> = { basics, features }
